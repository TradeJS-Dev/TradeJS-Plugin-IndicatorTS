import type { Candle } from '@tradejs/types';
import {
  chandelierPeriod,
  chopPeriod,
  cmfPeriod,
  connorsConfig,
  kamaConfig,
  stcConfig,
  ulcerPeriod,
  validClose,
  validPrice,
  vortexPeriod,
  williamsPeriod,
} from './indicators';

const rsiState = () => ({ gain: 0, loss: 0, count: 0 });
const emaState = () => ({ value: 0, count: 0 });
const stochasticState = () => ({
  window: [] as number[],
  smoothed: null as number | null,
});
const closeState = () => ({
  closes: [] as number[],
  drawdowns: [] as number[],
  average: 0,
  priceRsi: rsiState(),
  streakRsi: rsiState(),
  streak: null as number | null,
  returns: [] as number[],
  returnIndex: 0,
  fast: emaState(),
  slow: emaState(),
  first: stochasticState(),
  second: stochasticState(),
});
const priceState = () => ({
  highs: [] as number[],
  lows: [] as number[],
  ranges: [] as number[],
  plus: [] as number[],
  minus: [] as number[],
  atr: 0,
  previous: null as number | null,
});
const volumeState = () => ({ volumes: [] as number[], flows: [] as number[] });
const initialState = () => ({
  close: closeState(),
  price: priceState(),
  volume: volumeState(),
});
type State = ReturnType<typeof initialState>;
type Values = Record<string, number | null>;

// All windows are bounded. Sum from the oldest point for stable results even
// after a very large price/volume leaves the window.
function append(window: number[], value: number, period: number) {
  if (window.length === period) window.shift();
  window.push(value);
}
function sum(window: number[]) {
  let total = 0;
  for (let i = 0; i < window.length; i++) total += window[i]!;
  return total;
}
function maximum(window: number[], period: number) {
  let result = -Infinity;
  for (let i = window.length - period; i < window.length; i++)
    result = Math.max(result, window[i]!);
  return result;
}
function minimum(window: number[], period: number) {
  let result = Infinity;
  for (let i = window.length - period; i < window.length; i++)
    result = Math.min(result, window[i]!);
  return result;
}

function rsi(
  state: ReturnType<typeof rsiState>,
  period: number,
  change: number,
) {
  const up = Math.max(0, change),
    down = Math.max(0, -change);
  if (state.count < period) {
    state.gain += up;
    state.loss += down;
    if (++state.count < period) return null;
    state.gain /= period;
    state.loss /= period;
  } else {
    state.gain = (state.gain * (period - 1) + up) / period;
    state.loss = (state.loss * (period - 1) + down) / period;
  }
  if (state.loss === 0) return state.gain === 0 ? 50 : 100;
  return 100 - 100 / (1 + state.gain / state.loss);
}
function ema(
  state: ReturnType<typeof emaState>,
  period: number,
  value: number,
) {
  if (state.count < period) {
    state.value += value;
    if (++state.count < period) return null;
    state.value /= period;
  } else {
    const weight = 2 / (period + 1);
    state.value = value * weight + state.value * (1 - weight);
  }
  return state.value;
}
function stochastic(state: ReturnType<typeof stochasticState>, value: number) {
  const { kPeriod, dPeriod } = stcConfig;
  append(state.window, value, kPeriod);
  if (state.window.length < kPeriod) return null;
  const low = minimum(state.window, kPeriod),
    high = maximum(state.window, kPeriod);
  const raw =
    high === low ? (state.smoothed ?? 0) : ((value - low) * 100) / (high - low);
  state.smoothed =
    state.smoothed == null
      ? raw
      : state.smoothed + (2 / (dPeriod + 1)) * (raw - state.smoothed);
  return state.smoothed;
}
function updateClose(s: State['close'], close: number, out: Values) {
  const { period, fast, slow } = kamaConfig;
  const previous = s.closes.at(-1);
  if (s.closes.length >= period) {
    let distance = 0,
      last = close;
    for (let i = s.closes.length - 1; i >= s.closes.length - period; i--) {
      const price = s.closes[i]!;
      distance += Math.abs(last - price);
      last = price;
    }
    const efficiency = distance === 0 ? 0 : Math.abs(close - last) / distance;
    const slowWeight = 2 / (slow + 1);
    s.average +=
      (slowWeight + efficiency * (2 / (fast + 1) - slowWeight)) ** 2 *
      (close - s.average);
    out.indicatorTsKama10 = s.average;
  } else s.average = close;

  if (previous != null) {
    const { rsiPeriod, streakRsiPeriod, percentRankPeriod } = connorsConfig;
    const change = close - previous,
      old = s.streak,
      sign = Math.sign(change);
    s.streak = old != null && Math.sign(old) === sign ? old + sign : sign;
    const price = rsi(s.priceRsi, rsiPeriod, change);
    const streak =
      old == null ? null : rsi(s.streakRsi, streakRsiPeriod, s.streak - old);
    const rate = change / previous;
    // Rank is order independent. Replace the oldest return only after
    // comparison so the current bar never counts towards its own rank.
    if (s.returns.length === percentRankPeriod) {
      let below = 0;
      for (let i = 0; i < percentRankPeriod; i++)
        below += s.returns[i]! < rate ? 1 : 0;
      if (price != null && streak != null)
        out.indicatorTsConnorsRsi =
          (price + streak + (100 * below) / percentRankPeriod) / 3;
      s.returns[s.returnIndex] = rate;
      s.returnIndex = (s.returnIndex + 1) % percentRankPeriod;
    } else s.returns.push(rate);
  }
  append(s.closes, close, Math.max(ulcerPeriod, period));
  if (s.closes.length >= ulcerPeriod) {
    const peak = maximum(s.closes, ulcerPeriod);
    const drawdown = 100 * ((close - peak) / peak);
    append(s.drawdowns, drawdown * drawdown, ulcerPeriod);
    if (s.drawdowns.length === ulcerPeriod)
      out.indicatorTsUlcerIndex14 = Math.sqrt(sum(s.drawdowns) / ulcerPeriod);
  }
  // Align both EMA seeds on the slow EMA's first candle.
  const short =
    s.slow.count >= stcConfig.slow - stcConfig.fast
      ? ema(s.fast, stcConfig.fast, close)
      : null;
  const long = ema(s.slow, stcConfig.slow, close);
  if (short != null && long != null) {
    const first = stochastic(s.first, short - long);
    if (first != null) out.indicatorTsStc = stochastic(s.second, first);
  }
}

function updatePrice(
  s: State['price'],
  { high, low, close }: Candle,
  out: Values,
) {
  const range =
    s.previous == null
      ? high - low
      : Math.max(
          high - low,
          Math.abs(high - s.previous),
          Math.abs(low - s.previous),
        );
  if (s.previous != null) {
    append(s.ranges, range, chopPeriod);
    append(s.plus, Math.abs(high - s.lows.at(-1)!), vortexPeriod);
    append(s.minus, Math.abs(low - s.highs.at(-1)!), vortexPeriod);
  }
  s.previous = close;
  if (s.highs.length < chandelierPeriod) {
    s.atr += range;
    if (s.highs.length + 1 === chandelierPeriod) s.atr /= chandelierPeriod;
  } else s.atr = (s.atr * (chandelierPeriod - 1) + range) / chandelierPeriod;
  append(s.highs, high, chandelierPeriod);
  append(s.lows, low, chandelierPeriod);
  if (s.highs.length >= williamsPeriod) {
    const top = maximum(s.highs, williamsPeriod),
      bottom = minimum(s.lows, williamsPeriod);
    const width = top - bottom;
    out.indicatorTsWilliamsR14 =
      width === 0 ? -50 : -100 * ((top - close) / width);
    // Williams, CHOP and Vortex share the same 14-bar window.
    if (s.ranges.length === chopPeriod) {
      const total = sum(s.ranges);
      out.indicatorTsChop14 =
        width === 0
          ? 0
          : (100 * Math.log10(total / width)) / Math.log10(chopPeriod);
      out.indicatorTsVortexPlus14 = total === 0 ? 0 : sum(s.plus) / total;
      out.indicatorTsVortexMinus14 = total === 0 ? 0 : sum(s.minus) / total;
    }
  }
  if (s.highs.length === chandelierPeriod) {
    out.indicatorTsChandelierLong22 =
      maximum(s.highs, chandelierPeriod) - 3 * s.atr;
    out.indicatorTsChandelierShort22 =
      minimum(s.lows, chandelierPeriod) + 3 * s.atr;
  }
}
function updateVolume(
  s: State['volume'],
  { high, low, close, volume }: Candle,
  out: Values,
) {
  const multiplier =
    high === low ? 0 : (close - low - (high - close)) / (high - low);
  append(s.volumes, volume, cmfPeriod);
  append(s.flows, multiplier * volume, cmfPeriod);
  if (s.volumes.length === cmfPeriod) {
    const total = sum(s.volumes);
    out.indicatorTsCmf20 = total === 0 ? 0 : sum(s.flows) / total;
  }
}

export const indicatorStream = {
  id: 'indicatorts.v1',
  create(checkpoint?: string) {
    const state: State =
      checkpoint === undefined ? initialState() : JSON.parse(checkpoint);
    return {
      checkpoint: () => JSON.stringify(state),
      next(bar: Candle) {
        const values: Values = {
          indicatorTsWilliamsR14: null,
          indicatorTsChop14: null,
          indicatorTsCmf20: null,
          indicatorTsUlcerIndex14: null,
          indicatorTsKama10: null,
          indicatorTsConnorsRsi: null,
          indicatorTsVortexPlus14: null,
          indicatorTsVortexMinus14: null,
          indicatorTsStc: null,
          indicatorTsChandelierLong22: null,
          indicatorTsChandelierShort22: null,
        };
        if (validClose(bar)) updateClose(state.close, bar.close, values);
        else state.close = closeState();
        const valid = validPrice(bar);
        if (valid) updatePrice(state.price, bar, values);
        else state.price = priceState();
        if (valid && Number.isFinite(bar.volume) && bar.volume >= 0)
          updateVolume(state.volume, bar, values);
        else state.volume = volumeState();
        return values;
      },
    };
  },
};

// Compatibility with chart hosts that only call compute({data}).
type Stream = ReturnType<typeof indicatorStream.create>;
const histories = new WeakMap<
  readonly Candle[],
  { length: number; last: Candle; values: Values; stream: Stream }
>();
function same(a: Candle | undefined, b: Candle) {
  return (
    a?.timestamp === b.timestamp &&
    a?.close === b.close &&
    a?.high === b.high &&
    a?.low === b.low &&
    a?.volume === b.volume
  );
}
export function chartValue(data: readonly Candle[], key: string) {
  const bar = data.at(-1);
  if (!bar) return null;
  const saved = histories.get(data);
  if (saved && data.length === saved.length && same(bar, saved.last))
    return saved.values[key] ?? null;
  const appendOnly =
    saved && data.length === saved.length + 1 && same(data.at(-2), saved.last);
  const stream = appendOnly ? saved.stream : indicatorStream.create();
  if (!appendOnly)
    for (let i = 0; i < data.length - 1; i++) stream.next(data[i]!);
  const values = stream.next(bar);
  histories.set(data, {
    length: data.length,
    last: { ...bar },
    values,
    stream,
  });
  return values[key] ?? null;
}

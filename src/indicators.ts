import type { Candle } from '@tradejs/types';
import {
  ce,
  CEDefaultConfig,
  vortex as calculateVortex,
  VortexDefaultConfig,
  STCDefaultConfig,
  stc,
  ConnorsRSIDefaultConfig,
  crsi,
  chop,
  cmf,
  ui,
  willr,
  kama as calculateKama,
  KAMADefaultConfig,
} from 'indicatorts';

export const williamsPeriod = 14;
export const chopPeriod = 14;
export const cmfPeriod = 20;
export const ulcerPeriod = 14;
export const kamaConfig = { ...KAMADefaultConfig };

type Close = Pick<Candle, 'close'>;
type Bar = Pick<Candle, 'high' | 'low' | 'close'>;
type VolumeBar = Bar & Pick<Candle, 'volume'>;

export function validClose({ close }: Close) {
  return Number.isFinite(close) && close > 0;
}

// A break in the data restarts recursive smoothing. Only the valid suffix
// can contribute to the current point.
function recentCloses(data: readonly Close[], minimum: number) {
  const start = data.findLastIndex((bar) => !validClose(bar)) + 1;
  return data.length - start < minimum
    ? null
    : data.slice(start).map((bar) => bar.close);
}

export function kama(data: readonly Close[]): number | null {
  // The library echoes the unfiltered closes until the first adaptive value.
  const closes = recentCloses(data, kamaConfig.period + 1);
  return closes && lastFinite(calculateKama(closes, kamaConfig));
}

export function validPrice({ high, low, close }: Bar) {
  return (
    Number.isFinite(high) &&
    Number.isFinite(low) &&
    Number.isFinite(close) &&
    low <= close &&
    close <= high
  );
}

function prices<T extends Bar>(data: readonly T[], size: number) {
  if (data.length < size) return null;
  const bars = data.slice(-size);
  const highs: number[] = [],
    lows: number[] = [],
    closes: number[] = [];
  for (const bar of bars) {
    if (!validPrice(bar)) return null;
    const { high, low, close } = bar;
    highs.push(high);
    lows.push(low);
    closes.push(close);
  }
  return { bars, highs, lows, closes };
}

function lastFinite(series: number[]): number | null {
  const value = series.at(-1);
  return value != null && Number.isFinite(value) ? value : null;
}

export function williamsR(data: readonly Bar[]): number | null {
  const window = prices(data, williamsPeriod);
  if (!window) return null;
  return lastFinite(
    willr(window.highs, window.lows, window.closes, { period: williamsPeriod }),
  );
}

export function choppinessIndex(data: readonly Bar[]): number | null {
  // The first true range needs the close immediately before the period.
  const window = prices(data, chopPeriod + 1);
  if (!window) return null;
  return lastFinite(
    chop(window.highs, window.lows, window.closes, { period: chopPeriod }),
  );
}

export function chaikinMoneyFlow(data: readonly VolumeBar[]): number | null {
  const window = prices(data, cmfPeriod);
  if (!window) return null;
  const volumes = window.bars.map(({ volume }) => volume);
  if (volumes.some((volume) => !Number.isFinite(volume) || volume < 0))
    return null;
  return lastFinite(
    cmf(window.highs, window.lows, window.closes, volumes, {
      period: cmfPeriod,
    }),
  );
}

export function ulcerIndex(data: readonly Close[]): number | null {
  // Each of the 14 drawdowns needs its own full 14-close maximum.
  const size = 2 * ulcerPeriod - 1;
  if (data.length < size) return null;
  const closes = data.slice(-size).map(({ close }) => close);
  if (closes.some((close) => !Number.isFinite(close) || close <= 0))
    return null;
  return lastFinite(ui(closes, { period: ulcerPeriod }));
}

export const connorsConfig = { ...ConnorsRSIDefaultConfig };

export function connorsRsi(data: readonly Close[]): number | null {
  // 100 prior returns + the current return require 102 closes.
  const closes = recentCloses(data, connorsConfig.percentRankPeriod + 2);
  return closes && lastFinite(crsi(closes, connorsConfig));
}

export const stcConfig = { ...STCDefaultConfig };

export function schaffTrendCycle(data: readonly Close[]): number | null {
  const { slow, kPeriod } = stcConfig;
  const closes = recentCloses(data, slow + 2 * (kPeriod - 1));
  return closes && lastFinite(stc(closes, stcConfig));
}

export const vortexPeriod = VortexDefaultConfig.period;

export function vortex(data: readonly Bar[]) {
  const window = prices(data, vortexPeriod + 1);
  if (!window) return null;
  const result = calculateVortex(window.highs, window.lows, window.closes, {
    period: vortexPeriod,
  });
  const plus = lastFinite(result.plus);
  const minus = lastFinite(result.minus);
  return plus == null || minus == null ? null : { plus, minus };
}

export const chandelierPeriod = CEDefaultConfig.period;

export function chandelierExit(data: readonly Bar[]) {
  const start = data.findLastIndex((bar) => !validPrice(bar)) + 1;
  const size = data.length - start;
  if (size < chandelierPeriod) return null;
  const window = prices(data, size);
  if (!window) return null;
  const result = ce(window.highs, window.lows, window.closes, {
    period: chandelierPeriod,
  });
  const long = lastFinite(result.long);
  const short = lastFinite(result.short);
  return long == null || short == null ? null : { long, short };
}

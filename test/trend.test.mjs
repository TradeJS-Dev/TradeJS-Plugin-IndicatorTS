import test from 'node:test';
import assert from 'node:assert/strict';
import * as plugin from '@tradejs/plugin-indicatorts';
import {
  createIndicators,
  getPluginIndicatorCatalog,
  getPluginIndicatorRenderers,
  registerIndicatorEntries,
} from '@tradejs/core/indicators';
import { kama, crsi, stc, ce, vortex } from 'indicatorts';

const closeBars = (values) => values.map((close) => ({ close }));
const rising = (count) =>
  Array.from({ length: count }, (_, i) => ({
    low: 99 + i,
    high: 101 + i,
    close: 100 + i,
  }));

function near(value, expected) {
  assert.ok(
    Number.isFinite(value) && Math.abs(value - expected) < 1e-10,
    `expected ${expected}, received ${value}`,
  );
}

test('KAMA starts with the tenth close and carries its first adaptive value forward', () => {
  const bars = rising(12);
  assert.equal(plugin.kama(bars.slice(0, 10)), null);
  // With no reversals the efficiency ratio is one, so the weight is (2/3)^2.
  const first = 109 + 4 / 9;
  near(plugin.kama(bars.slice(0, 11)), first);
  near(plugin.kama(bars), first + ((111 - first) * 4) / 9);
});

test('Connors RSI compares the current return to 100 earlier returns, excluding ties', () => {
  const flat = closeBars(Array(102).fill(100));
  assert.equal(plugin.connorsRsi(flat.slice(1)), null);
  // Both RSIs are 50 on flat prices. No earlier return is strictly smaller.
  near(plugin.connorsRsi(flat), 100 / 3);
  near(plugin.connorsRsi([...flat, { close: 101 }]), 100);
  // A steady unit increase gives two RSIs of 100 but decreasing percent gains.
  near(plugin.connorsRsi(rising(102)), 200 / 3);
});

test('Schaff Trend Cycle warms up twice and smooths a new high with weight 1/2', () => {
  const flat = closeBars(Array(68).fill(100));
  assert.equal(plugin.schaffTrendCycle(flat.slice(1)), null);
  assert.equal(plugin.schaffTrendCycle(flat), 0);
  // Successive highs in both stochastic windows give 0 → 50 → 75.
  near(plugin.schaffTrendCycle([...flat, { close: 110 }]), 50);
  near(plugin.schaffTrendCycle([...flat, { close: 110 }, { close: 120 }]), 75);
});

test('Vortex uses the previous bar in all 14 movements and keeps both directions', () => {
  const bars = rising(15);
  assert.equal(plugin.vortex(bars.slice(1)), null);
  // Every true range is 2. Positive and negative movements are 3 and 1.
  assert.deepEqual(plugin.vortex(bars), { plus: 1.5, minus: 0.5 });
  assert.deepEqual(plugin.vortex(bars.toReversed()), { plus: 0.5, minus: 1.5 });
  assert.deepEqual(
    plugin.vortex(Array(15).fill({ high: 3, low: 3, close: 3 })),
    { plus: 0, minus: 0 },
  );
});

test('Chandelier Exit keeps Wilder ATR when the old extremes leave the 22-bar window', () => {
  const quiet = { high: 101, low: 99, close: 100 };
  const bars = [{ high: 112, low: 88, close: 100 }, ...Array(21).fill(quiet)];
  // First ATR = (24 + 21 × 2) / 22 = 3. The next ATR is (21 × 3 + 2) / 22.
  assert.equal(plugin.chandelierExit(bars.slice(1)), null);
  assert.deepEqual(plugin.chandelierExit(bars), { long: 103, short: 97 });
  const next = plugin.chandelierExit([...bars, quiet]);
  near(next.long, 101 - (3 * 65) / 22);
  near(next.short, 99 + (3 * 65) / 22);
});

const history = Array.from({ length: 240 }, (_, i) => {
  const close = 100 + i / 30 + Math.cos(i / 6) * 3 + Math.sin(i * 1.41);
  return {
    timestamp: 1700000100000 + i * 900000,
    open: close,
    close,
    high: close + (i % 5) + 0.1,
    low: close - (i % 3) - 0.3,
    volume: 5,
    turnover: close * 5,
  };
});

test('TradeJS chart matches full library series on every candle, including the first point', () => {
  const scope = 'chart-trend';
  registerIndicatorEntries(plugin.default.indicatorEntries, 'test', scope);
  const catalog = getPluginIndicatorCatalog(scope);
  const renderers = getPluginIndicatorRenderers(scope);
  const controller = createIndicators([], [], {
    pluginRegistryScope: scope,
    includeMlPayload: false,
  });
  const highs = history.map((bar) => bar.high);
  const lows = history.map((bar) => bar.low);
  const closes = history.map((bar) => bar.close);
  const vi = vortex(highs, lows, closes);
  const stops = ce(highs, lows, closes);
  const expected = [
    {
      key: 'indicatorTsKama10',
      first: 11,
      series: kama(closes),
      pane: 'candle_pane',
    },
    {
      key: 'indicatorTsConnorsRsi',
      first: 102,
      series: crsi(closes),
      guides: [90, 10],
    },
    { key: 'indicatorTsStc', first: 68, series: stc(closes), guides: [75, 25] },
    {
      key: 'indicatorTsVortexPlus14',
      first: 15,
      series: vi.plus,
      pane: 'indicatorTsVortex14',
    },
    {
      key: 'indicatorTsVortexMinus14',
      first: 15,
      series: vi.minus,
      pane: 'indicatorTsVortex14',
    },
    {
      key: 'indicatorTsChandelierLong22',
      first: 22,
      series: stops.long,
      pane: 'candle_pane',
    },
    {
      key: 'indicatorTsChandelierShort22',
      first: 22,
      series: stops.short,
      pane: 'candle_pane',
    },
  ];
  for (const { key, pane, guides = [] } of expected) {
    const item = catalog.find((item) => item.id === key);
    assert.equal(item?.enabled, false, key);
    const { renderer } = renderers.find((item) => item.indicatorId === key);
    const [line, ...levels] = renderer.figures;
    assert.equal(line.key, key);
    assert.equal(line.type, 'line');
    assert.equal(renderer.paneId, pane);
    assert.deepEqual(
      levels.map((v) => v.constant),
      guides,
    );
  }
  for (const [i, bar] of history.entries()) {
    controller.next(bar);
    for (const { key, first, series } of expected) {
      const value = controller.latestNumber(key);
      if (i + 1 < first) assert.equal(value, undefined, key);
      else near(value, series[i]);
    }
  }
});

test('corrections, independent histories and invalid candles restart only the affected calculations', () => {
  const values = (data) => {
    const vi = plugin.vortex(data);
    const stops = plugin.chandelierExit(data);
    return {
      indicatorTsKama10: plugin.kama(data),
      indicatorTsConnorsRsi: plugin.connorsRsi(data),
      indicatorTsStc: plugin.schaffTrendCycle(data),
      indicatorTsVortexPlus14: vi?.plus ?? null,
      indicatorTsVortexMinus14: vi?.minus ?? null,
      indicatorTsChandelierLong22: stops?.long ?? null,
      indicatorTsChandelierShort22: stops?.short ?? null,
    };
  };
  function check(data, reference) {
    for (const [key, expected] of Object.entries(reference)) {
      const entry = plugin.indicatorEntries.find(
        (item) => item.historyKey === key,
      );
      const actual = entry.compute({ data, candle: data.at(-1) });
      if (expected == null) assert.equal(actual, null, key);
      else near(actual, expected);
    }
  }

  const a = history.slice(0, 120),
    b = history.slice(100, 220);
  check(a, values(a));
  check(b, values(b));
  a[119] = { ...a[119], close: a[119].low };
  check(a, values(a));
  b.push(history[220]);
  check(b, values(b));
  a.push(history[120]);
  check(a, values(a));

  a.push({ ...history[121], high: NaN });
  const partial = values(a);
  assert.equal(partial.indicatorTsChandelierShort22, null);
  assert.equal(partial.indicatorTsVortexPlus14, null);
  assert.ok(Number.isFinite(partial.indicatorTsConnorsRsi));
  check(a, partial);
  a.push({ ...history[122], close: NaN });
  const missing = values([]);
  assert.ok(Object.values(missing).every((value) => value === null));
  assert.deepEqual(values(a), missing);
  check(a, missing);
  const suffix = history.slice(123);
  for (const [index, bar] of suffix.entries()) {
    a.push(bar);
    if ([9, 10, 14, 21, 67, 100, 101, 116].includes(index)) {
      const expected = values(suffix.slice(0, index + 1));
      assert.deepEqual(values(a), expected);
      check(a, expected);
    }
  }
});

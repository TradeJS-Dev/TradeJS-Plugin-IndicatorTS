import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  createIndicators,
  registerIndicatorEntries,
  getPluginIndicatorCatalog,
  getPluginIndicatorRenderers,
} from '@tradejs/core/indicators';
import plugin, {
  williamsR,
  choppinessIndex,
  chaikinMoneyFlow,
  ulcerIndex,
  kama,
  connorsRsi,
  vortex,
  schaffTrendCycle,
  chandelierExit,
  indicatorEntries,
} from '@tradejs/plugin-indicatorts';
import { willr, chop, cmf, ui } from 'indicatorts';

function assertClose(actual, expected) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) < 1e-10,
    `expected ${expected}, received ${actual}`,
  );
}

test('CHOP (14) uses the previous close across a gap, outside the high-low range', () => {
  const data = [
    { high: 99, low: 97, close: 98 },
    ...Array.from({ length: 14 }, (_, i) => ({
      high: 102 + i,
      low: 100 + i,
      close: 101 + i,
    })),
  ];
  // Hand calculation: TR = 4 + 13 × 2 = 30, range = 115 − 100 = 15.
  assertClose(choppinessIndex(data), (100 * Math.log(2)) / Math.log(14));
  assert.equal(choppinessIndex(data.slice(1)), null);
});

test('CMF (20) weights closes by volume and counts flat bars in total volume', () => {
  const bar = { high: 120, low: 100, close: 110, volume: 1 };
  const data = [
    ...Array(16).fill(bar),
    { high: 110, low: 110, close: 110, volume: 2 },
    { ...bar, close: 120, volume: 4 },
    { ...bar, close: 100, volume: 6 },
    { ...bar, close: 115, volume: 2 },
  ];
  // Money flow = 0 + 4 − 6 + 0.5 × 2 = −1, total volume = 30.
  assertClose(chaikinMoneyFlow(data), -1 / 30);
  assert.equal(chaikinMoneyFlow(data.slice(1)), null);
  assert.equal(chaikinMoneyFlow(Array(20).fill({ ...bar, volume: 0 })), 0);
});

test('Ulcer Index (14) uses 14 rolling peaks and drops the oldest peak on time', () => {
  const data = [{ close: 100 }, ...Array(26).fill({ close: 90 })];
  // Only the first of the final 14 closes still has a 10% drawdown.
  assert.equal(ulcerIndex(data.slice(0, 26)), null);
  assertClose(ulcerIndex(data), Math.sqrt(100 / 14));
  assert.equal(ulcerIndex([...data, { close: 90 }]), 0);

  // Two drawdowns from 100 of 10% and 20%, all others zero.
  const decline = [
    ...Array(25).fill({ close: 100 }),
    { close: 90 },
    { close: 80 },
  ];
  assertClose(ulcerIndex(decline), Math.sqrt(500 / 14));
});

const bars = Array.from({ length: 44 }, (_, i) => ({
  timestamp: 1700000100000 + i * 900000,
  open: 100 + (i % 7),
  high: 106 + (i % 8),
  low: 91 + (i % 5),
  close: 100 + (i % 6),
  volume: 1 + (i % 9),
  turnover: (1 + (i % 9)) * (100 + (i % 6)),
}));

test('each chart line uses its own series and starts on its first complete window', () => {
  const scope = 'indicator-ts-test';
  assert.deepEqual(plugin.indicatorEntries, indicatorEntries);
  registerIndicatorEntries(plugin.indicatorEntries, 'test', scope);
  const catalog = getPluginIndicatorCatalog(scope);
  const renderers = getPluginIndicatorRenderers(scope);
  const history = createIndicators(bars, [], {
    pluginRegistryScope: scope,
    includeMlPayload: false,
  }).result();

  const highs = bars.map((x) => x.high);
  const lows = bars.map((x) => x.low);
  const closes = bars.map((x) => x.close);
  const volumes = bars.map((x) => x.volume);
  const cases = [
    {
      id: 'indicatorTsWilliamsR14',
      period: 14,
      first: 14,
      calculate: williamsR,
      full: willr(highs, lows, closes, { period: 14 }),
      guides: [-20, -80],
    },
    {
      id: 'indicatorTsChop14',
      period: 14,
      first: 15,
      calculate: choppinessIndex,
      full: chop(highs, lows, closes, { period: 14 }),
      guides: [61.8, 38.2],
    },
    {
      id: 'indicatorTsCmf20',
      period: 20,
      first: 20,
      calculate: chaikinMoneyFlow,
      full: cmf(highs, lows, closes, volumes, { period: 20 }),
      guides: [0],
    },
    {
      id: 'indicatorTsUlcerIndex14',
      period: 14,
      first: 27,
      calculate: ulcerIndex,
      full: ui(closes, { period: 14 }),
      guides: [],
    },
  ];
  assert.equal(catalog.length, 11);
  assert.equal(renderers.length, 11);
  for (const { id, period, first, calculate, full, guides } of cases) {
    const item = catalog.find((entry) => entry.id === id);
    assert.equal(item.enabled, false);
    assert.deepEqual(item.periods, [period]);
    const { renderer } = renderers.find((entry) => entry.indicatorId === id);
    const [line, ...levels] = renderer.figures;
    assert.equal(line.key, id);
    assert.equal(line.type, 'line');
    assert.deepEqual(
      levels.map((figure) => figure.constant),
      guides,
    );
    const series = history[line.key];
    assert.equal(series.length, bars.length - first + 1);
    for (let count = 1; count <= bars.length; count++) {
      const value = calculate(bars.slice(0, count));
      if (count < first) {
        assert.equal(value, null);
      } else {
        assertClose(value, full[count - 1]);
        // The streaming sum drops expired drawdowns before summing the window.
        // Indicator TS subtracts them from a running sum, rounding differently.
        if (id === 'indicatorTsUlcerIndex14')
          assertClose(series[count - first], value);
        else assert.equal(series[count - first], value);
      }
    }
  }
});

test('flat prices have zero CHOP, CMF and Ulcer Index', () => {
  const flat = Array(27).fill({ high: 100, low: 100, close: 100, volume: 5 });
  assert.equal(choppinessIndex(flat), 0);
  assert.equal(chaikinMoneyFlow(flat), 0);
  assert.equal(ulcerIndex(flat), 0);
});

test('invalid inputs only affect the indicators and windows that use them', () => {
  for (const close of [Infinity, NaN, 0, -1]) {
    assert.equal(ulcerIndex([...bars, { close }]), null);
  }
  for (const volume of [NaN, Infinity, -1]) {
    const invalid = { ...bars[0], volume };
    assert.equal(chaikinMoneyFlow([...bars, invalid]), null);
    assert.equal(chaikinMoneyFlow([invalid, ...bars]), chaikinMoneyFlow(bars));
    assert.ok(Number.isFinite(choppinessIndex([...bars, invalid])));
  }
  for (const high of [NaN, Infinity, 80]) {
    const invalid = { ...bars[0], high };
    assert.equal(choppinessIndex([...bars, invalid]), null);
    assert.equal(chaikinMoneyFlow([...bars, invalid]), null);
  }
});

test('Williams %R warmup, range, flat market, invalid data and corrections', () => {
  const data = Array(14).fill({ high: 120, low: 100, close: 115 });
  assert.equal(williamsR(data), -25);
  assert.equal(williamsR(data.slice(1)), null);
  assert.equal(williamsR(Array(14).fill({ high: 1, low: 1, close: 1 })), -50);
  for (const close of [121, Infinity, NaN, 99])
    assert.equal(williamsR([...data, { ...data[0], close }]), null);
  assert.equal(williamsR([...data, { ...data[0], close: 100 }]), -100);
  assert.equal(williamsR(data), -25);
});

test('CommonJS and ES modules expose the same nine calculations', () => {
  const cjs = createRequire(import.meta.url)('@tradejs/plugin-indicatorts');
  const data = [...bars, ...bars, ...bars];
  const calculations = {
    williamsR,
    choppinessIndex,
    chaikinMoneyFlow,
    ulcerIndex,
    kama,
    connorsRsi,
    vortex,
    schaffTrendCycle,
    chandelierExit,
  };
  for (const [name, calculate] of Object.entries(calculations)) {
    const expected = calculate(data);
    assert.notEqual(expected, null);
    assert.deepEqual(cjs[name](data), expected, name);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import {
  createIndicators,
  registerIndicatorEntries,
  getPluginIndicatorRenderers,
} from '@tradejs/core/indicators';
import plugin, {
  williamsR,
  indicatorEntries,
} from '@tradejs/plugin-indicatorts';
import { willr } from 'indicatorts';
const bars = Array.from({ length: 44 }, (_, i) => ({
  timestamp: 1700000100000 + i * 900000,
  open: 100 + (i % 7),
  high: 106 + (i % 8),
  low: 91 + (i % 5),
  close: 100 + (i % 6),
  volume: 2,
  turnover: 202,
}));
test('every aligned prefix matches the library and TradeJS chart', () => {
  const scope = 'indicator-ts-test';
  const [entry] = indicatorEntries;
  assert.deepEqual(plugin.indicatorEntries, indicatorEntries);
  registerIndicatorEntries(indicatorEntries, 'test', scope);
  const series = createIndicators(bars, [], {
    pluginRegistryScope: scope,
    includeMlPayload: false,
  }).result()[entry.historyKey];
  const full = willr(
    bars.map((x) => x.high),
    bars.map((x) => x.low),
    bars.map((x) => x.close),
    { period: 14 },
  );
  assert.equal(series.length, bars.length - 13);
  for (let i = 0; i < bars.length; i++) {
    const v = williamsR(bars.slice(0, i + 1));
    assert.equal(v, i < 13 ? null : full[i]);
    if (i >= 13) assert.equal(series[i - 13], v);
  }
  assert.equal(
    getPluginIndicatorRenderers(scope)[0].renderer.figures[0].key,
    entry.historyKey,
  );
});
test('warmup, range, flat market, invalid data and corrections', () => {
  const data = Array(14).fill({ high: 120, low: 100, close: 115 });
  assert.equal(williamsR(data), -25);
  assert.equal(williamsR(data.slice(1)), null);
  assert.equal(williamsR(Array(14).fill({ high: 1, low: 1, close: 1 })), -50);
  for (const close of [121, Infinity, NaN, 99])
    assert.equal(williamsR([...data, { ...data[0], close }]), null);
  assert.equal(williamsR([...data, { ...data[0], close: 100 }]), -100);
  assert.equal(williamsR(data), -25);
  assert.equal(
    createRequire(import.meta.url)('@tradejs/plugin-indicatorts').williamsR(
      data,
    ),
    -25,
  );
});

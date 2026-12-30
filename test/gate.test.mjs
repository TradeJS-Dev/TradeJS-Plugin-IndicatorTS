import test from 'node:test';
import assert from 'node:assert/strict';
import { projectAiFeatures } from '@tradejs/core/aiFeatures';
import * as p from '@tradejs/plugin-indicatorts';

const bars = Array.from({ length: 450 }, (_, i) => {
  const close = 100 + Math.cos(i / 25) * 4 + Math.sin(i / 3) + i / 500;
  return {
    timestamp: i * 900000,
    high: close + 2 + (i % 4),
    low: close - 1 - (i % 3),
    close,
    volume: (i % 15) + 1,
  };
});
const stream = p.indicatorEntries[0].stream;
const definitions = p.indicatorEntries.flatMap((entry) => entry.aiFeatures);
const expected = (data) => {
  const vi = p.vortex(data),
    stop = p.chandelierExit(data);
  return {
    indicatorTsWilliamsR14: p.williamsR(data),
    indicatorTsChop14: p.choppinessIndex(data),
    indicatorTsCmf20: p.chaikinMoneyFlow(data),
    indicatorTsUlcerIndex14: p.ulcerIndex(data),
    indicatorTsKama10: p.kama(data),
    indicatorTsConnorsRsi: p.connorsRsi(data),
    indicatorTsVortexPlus14: vi?.plus ?? null,
    indicatorTsVortexMinus14: vi?.minus ?? null,
    indicatorTsStc: p.schaffTrendCycle(data),
    indicatorTsChandelierLong22: stop?.long ?? null,
    indicatorTsChandelierShort22: stop?.short ?? null,
  };
};
function project(candle, pluginIndicators) {
  return projectAiFeatures(definitions, {
    signal: {
      additionalIndicators: { baseContext: { candle, pluginIndicators } },
    },
    payload: {},
  }).values;
}
function compare(actual, expected, key) {
  if (expected == null) assert.equal(actual, null, key);
  else
    assert.ok(
      Number.isFinite(actual) && Math.abs(actual - expected) < 1e-9,
      key + ' expected ' + expected + ' got ' + actual,
    );
}

test('all eleven inputs use decision-time values, regardless of chart visibility', () => {
  assert.equal(definitions.length, 11);
  assert.ok(
    p.indicatorEntries.every(
      (entry) =>
        entry.stream === stream && entry.aiEnabled && !entry.indicator.enabled,
    ),
  );
  assert.ok(
    definitions.every(
      (d) =>
        d.stationary &&
        d.source === 'signal' &&
        d.scope === 'target' &&
        d.role === 'input' &&
        d.version === 1,
    ),
  );
  const controller = stream.create();
  const history = [];
  for (const bar of bars) {
    history.push(bar);
    const raw = controller.next(bar);
    const values = project(bar, raw);
    for (const [key, value] of Object.entries(expected(history))) {
      compare(raw[key], value, key);
      const price = /Kama|Chandelier/.test(key);
      const id = price ? key + 'ToClose' : key;
      compare(
        values[id],
        price && value != null ? value / bar.close : value,
        id,
      );
    }
  }
});

test('stream resumes exactly at any warmup boundary and resets only affected windows', () => {
  const original = stream.create();
  for (const [i, bar] of bars.entries()) {
    const restored = stream.create(original.checkpoint());
    const input =
      i === 180
        ? { ...bar, volume: NaN }
        : i === 280
          ? { ...bar, high: NaN }
          : i === 320
            ? { ...bar, close: NaN }
            : bar;
    const values = original.next(input);
    assert.deepEqual(restored.next(input), values);
    if (i === 180) {
      assert.equal(values.indicatorTsCmf20, null);
      assert.ok(Number.isFinite(values.indicatorTsStc));
    }
    if (i === 280) {
      assert.equal(values.indicatorTsChandelierLong22, null);
      assert.ok(Number.isFinite(values.indicatorTsConnorsRsi));
    }
    if (i === 320) assert.ok(Object.values(values).every((v) => v === null));
    if (i > 320) {
      for (const [key, value] of Object.entries(
        expected(bars.slice(321, i + 1)),
      ))
        compare(values[key], value, key);
    }
  }
  assert.ok(original.checkpoint().length < 10000);
});

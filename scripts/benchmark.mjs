import { createRequire } from 'node:module';
import path from 'node:path';
import { indicatorEntries } from '@tradejs/plugin-indicatorts';

const root = process.env.TRADEJS_FRAMEWORK_REPOSITORY_ROOT;
const require = createRequire(
  root ? path.resolve(root, 'package.json') : import.meta.url,
);
const {
  createIndicators,
  registerIndicatorEntries,
} = require('@tradejs/core/indicators');
registerIndicatorEntries(
  indicatorEntries,
  'indicator-ts',
  path.resolve('plugin'),
);
const bars = Array.from({ length: 20000 }, (_, i) => {
  const close = 100 + i / 300 + Math.sin(i / 9) + Math.cos(i / 4);
  return {
    timestamp: 1700000100000 + i * 900000,
    open: close - 0.15,
    close,
    high: close + 2 + (i % 4),
    low: close - 1 - (i % 3),
    volume: 2 + (i % 6),
    turnover: close * (2 + (i % 6)),
  };
});
const reference = bars.map(({ timestamp }, i) => {
  const close = 30000 + i + Math.sin(i / 37) * 123;
  return {
    timestamp,
    open: close,
    close,
    high: close + 5,
    low: close - 4,
    volume: 100,
    turnover: close * 100,
  };
});
// Separate startup from steady-state reads. For a source build also exercise
// real signal construction and the host's decision-time feature projection.
const { buildStrategySignal } = require('@tradejs/core/strategies');
const buildAiPayload = root
  ? require('@tradejs/node/ai').buildAiPayload
  : undefined;
function run(scope, every, signals = false) {
  const withPlugin = scope === 'plugin';
  const start = performance.now();
  const controller = createIndicators([], [], {
    pluginRegistryScope: path.resolve(scope),
  });
  let last;
  let prepared, latestPayload;
  for (let i = 0; i < bars.length; i++) {
    controller.advance(bars[i], reference[i]);
    if ((i + 1) % every === 0) {
      if (signals) {
        const indicators = controller.snapshot();
        last = indicators.baseContext;
        const bar = bars[i];
        latestPayload = buildAiPayload(
          buildStrategySignal({
            signalId: 'benchmark',
            strategy: 'IndicatorFixture',
            symbol: 'SOLUSDT',
            interval: '15',
            direction: 'LONG',
            timestamp: bar.timestamp,
            prices: {
              currentPrice: bar.close,
              takeProfitPrice: bar.close + 10,
              stopLossPrice: bar.close - 5,
              riskRatio: 2,
            },
            indicators,
          }),
        );
      } else last = controller.latestSnapshot()?.baseContext;
    }
    if (i === 999) prepared = performance.now();
  }
  if (
    !last ||
    (withPlugin &&
      !indicatorEntries.every(({ historyKey }) =>
        Number.isFinite(controller.latestNumber(historyKey)),
      ))
  )
    throw new Error('incomplete calculation');
  const end = performance.now();
  if (
    signals &&
    Object.keys(latestPayload.featureSnapshot?.values ?? {}).length !==
      (withPlugin ? indicatorEntries.length : 0)
  )
    throw new Error('incomplete AI projection');
  return { total: end - start, seed: prepared - start, steady: end - prepared };
}
const median = (values) =>
  Number(
    values.sort((a, b) => a - b)[Math.floor(values.length / 2)].toFixed(2),
  );
for (const { every, signals } of [
  { every: 100 },
  { every: 1 },
  ...(root ? [{ every: 100, signals: true }] : []),
]) {
  const times = { base: [], plugin: [] };
  for (let i = 0; i < 7; i++) {
    for (const scope of i % 2 ? ['plugin', 'base'] : ['base', 'plugin']) {
      if (signals) process.env.PROJECT_CWD = path.resolve(scope);
      const elapsed = run(scope, every, signals);
      if (i >= 2) times[scope].push(elapsed);
    }
  }
  const base = median(times.base.map((x) => x.total)),
    plugin = median(times.plugin.map((x) => x.total));
  console.log({
    candles: bars.length,
    contextEvery: every,
    withAiProjection: !!signals,
    seed1000Ms: [
      median(times.base.map((x) => x.seed)),
      median(times.plugin.map((x) => x.seed)),
    ],
    steady19000Ms: [
      median(times.base.map((x) => x.steady)),
      median(times.plugin.map((x) => x.steady)),
    ],
    baseMs: base,
    pluginMs: plugin,
    overheadPct: Math.round((plugin / base - 1) * 1000) / 10,
  });
}

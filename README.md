# Indicator TS for TradeJS

[По-русски](README.ru.md) · [Marketplace](https://tradejs.dev/marketplace/indicatorts) · [indicatorts 2.6.2](https://www.npmjs.com/package/indicatorts)

Plot nine Indicator TS indicators on TradeJS charts. KAMA and Chandelier Exit overlay the candles. The other indicators appear below the price chart.

> **[Trading risks](https://docs.tradejs.dev/introduction/trading-risks)**
>
> Indicator values are not investment advice. The plugin places no orders. Trading can result in losses.

## Installation

Node.js 24 · Chart support from TradeJS 3.1.30

```sh
npm install --save-exact @tradejs/plugin-indicatorts
```

Add the package to the indicator list in `tradejs.config.ts`.

```ts
indicators: ['@tradejs/plugin-indicatorts'],
```

## On the chart

Select the **Indicator TS** lines in the chart menu. All 11 lines are off by default. You can toggle each direction of Vortex and Chandelier Exit independently.

| Indicator                          | First point | What the line measures                                              | Dashed guides |
| ---------------------------------- | ----------- | ------------------------------------------------------------------- | ------------- |
| Williams %R (14)                   | Candle 14   | Position of the close in the last 14 candles’ range                 | −20 and −80   |
| CHOP (14)                          | Candle 15   | How much candle ranges overlap, accounting for price gaps           | 61.8 and 38.2 |
| CMF (20)                           | Candle 20   | Volume-weighted position of each close within its candle            | 0             |
| Ulcer Index (14)                   | Candle 27   | Root mean square of percentage drawdowns from rolling closing highs | —             |
| KAMA (10, 2, 30)                   | Candle 11   | Kaufman's adaptive moving average on the price chart                | —             |
| Connors RSI (3, 2, 100)            | Candle 102  | Average of two RSIs and the percentile rank of the latest return    | 90 and 10     |
| Vortex (14)                        | Candle 15   | Positive (+VI) and negative (−VI) movement in a shared pane         | —             |
| Schaff Trend Cycle (23, 50, 10, 3) | Candle 68   | Two smoothed stochastic passes over MACD                            | 75 and 25     |
| Chandelier Exit (22)               | Candle 22   | Long and Short levels three ATRs from the 22-bar high and low       | —             |

CHOP needs the close immediately before the period. For Ulcer Index, each of the 14 drawdowns needs its own 14-candle high, so the first point requires 27 closes.

KAMA starts at the first adaptive value. Connors RSI compares the current return to the previous 100 returns. Schaff Trend Cycle needs 50 candles for its slow average and another 9 for each normalization pass. KAMA, Connors RSI, Schaff Trend Cycle and Chandelier Exit carry earlier values forward. Use the same starting candle for reproducible results.

## Strategy and AI inputs

The TradeJS build with `IndicatorPluginEntry.stream` and `aiEnabled` supports these inputs. Chart visibility is independent. The plugin advances once per closed candle and saves bounded state for each controller. Older hosts support the chart only.

Read current values by history key in `baseContext.pluginIndicators`. The plugin returns `null` during warmup or when a required input is invalid. The gate reads `payload.featureSnapshot.values` and discovery uses the prefix `registered.`. The eleven version 1 inputs are stationary target-symbol measurements. They introduce no entry rules.

| Context keys                                                                       | Gate values                                                                     |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `indicatorTsWilliamsR14`, `indicatorTsUlcerIndex14`                                | Same keys, percent                                                              |
| `indicatorTsChop14`, `indicatorTsConnorsRsi`, `indicatorTsStc`                     | Same keys, index points                                                         |
| `indicatorTsCmf20`, `indicatorTsVortexPlus14`, `indicatorTsVortexMinus14`          | Same keys, ratios                                                               |
| `indicatorTsKama10`, `indicatorTsChandelierLong22`, `indicatorTsChandelierShort22` | Price divided by the decision candle close, with `ToClose` appended to each key |

Create a fresh AI export after enabling these features. A historical export cannot supply the original decision-time values.

## Example

Supply candles oldest first. Functions return the latest value or `null` while warming up. `vortex` returns `plus` and `minus`. `chandelierExit` returns `long` and `short`. Each pair is `null` until both lines are ready.

```sh
node --input-type=module <<'JS'
import {
  williamsR, choppinessIndex, chaikinMoneyFlow, ulcerIndex,
  kama, connorsRsi, vortex, schaffTrendCycle, chandelierExit,
} from '@tradejs/plugin-indicatorts';

const bars = Array.from({length: 102}, (_, i) => ({
  high: 101 + i, low: 99 + i, close: 100 + i, volume: 2,
}));
const vi = vortex(bars);
const exit = chandelierExit(bars);
const values = [
  williamsR(bars), choppinessIndex(bars), chaikinMoneyFlow(bars), ulcerIndex(bars),
  kama(bars), connorsRsi(bars), vi.plus, vi.minus, schaffTrendCycle(bars),
  exit.long, exit.short,
];
console.log(values.map(x => x.toFixed(2)).join(' '));
JS
```

Output in table order

```text
-6.67 23.65 0.00 0.00 199.75 66.67 1.50 0.50 0.00 196.00 185.00
```

Williams %R and CHOP need `high`, `low` and `close`. For a zero price range, Williams %R returns −50 and CHOP returns 0. CMF also needs nonnegative `volume` and returns 0 if total volume is zero. Ulcer Index only needs positive `close` values.

KAMA, Connors RSI and Schaff Trend Cycle need positive closes. Vortex and Chandelier Exit need `high`, `low` and `close`. An invalid input restarts warm-up for the indicators that use it. Chandelier Exit plots levels only. It never submits orders.

## Local checks

```sh
corepack enable
yarn install --immutable
yarn checks
yarn benchmark
```

Set `TRADEJS_FRAMEWORK_REPOSITORY_ROOT` to benchmark a local framework build. The benchmark reports median times on the same 20,000 synthetic candles with and without the plugin.

MIT · [TradeJS](https://tradejs.dev)

# Indicator TS for TradeJS

[По-русски](README.ru.md) · [Marketplace](https://tradejs.dev/marketplace/indicatorts) · [indicatorts 2.6.2](https://www.npmjs.com/package/indicatorts)

Plot the 14-bar Williams %R oscillator on TradeJS charts with Indicator TS. The first point appears on the 14th candle. Each value uses only the last 14 highs, lows and closes. A flat window produces −50, the library’s neutral value.

> **[Trading risks](https://docs.tradejs.dev/introduction/trading-risks)**
>
> Indicator values are not investment advice. The plugin places no orders. Trading can result in losses.

## Installation

Node.js 24 · TradeJS 3.1.30

```sh
npm install --save-exact @tradejs/plugin-indicatorts
```

Add the package to the existing list in tradejs.config.ts.

```ts
indicators: ['@tradejs/plugin-indicatorts'],
```

## Example

Enable Indicator TS · Williams %R (14) in the chart menu. This standalone check prints −25.

```sh
node --input-type=module <<'JS'
import { williamsR } from '@tradejs/plugin-indicatorts';
const bars = Array.from({length: 14}, () => ({high: 120, low: 100, close: 115}));
console.log(williamsR(bars));
JS
```

The lines at −20 and −80 are visual references. This indicator never submits orders. The caller supplies candles in chronological order.

## Local checks

```sh
corepack enable
yarn install --immutable
yarn checks
```

MIT · [TradeJS](https://tradejs.dev)

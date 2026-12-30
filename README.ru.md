# Indicator TS для TradeJS

[English](README.md) · [Marketplace](https://tradejs.dev/marketplace/indicatorts) · [indicatorts 2.6.2](https://www.npmjs.com/package/indicatorts)

Выводит осциллятор Williams %R за 14 свечей в отдельной области графика TradeJS. Первая точка появляется на 14-й свече. Для каждой точки используются только максимумы, минимумы и цены закрытия последних 14 свечей. При постоянной цене библиотека возвращает −50.

> **[Риски торговли](https://docs.tradejs.dev/ru/introduction/trading-risks)**
>
> Значения индикатора не являются инвестиционной рекомендацией. Плагин не выставляет заявки. При торговле возможны убытки.

## Установка

Node.js 24 · TradeJS 3.1.30

```sh
npm install --save-exact @tradejs/plugin-indicatorts
```

Добавьте пакет в существующую конфигурацию проекта в tradejs.config.ts.

```ts
indicators: ['@tradejs/plugin-indicatorts'],
```

## Пример

В меню графика включите Indicator TS · Williams %R (14). Этот пример выводит −25.

```sh
node --input-type=module <<'JS'
import { williamsR } from '@tradejs/plugin-indicatorts';
const bars = Array.from({length: 14}, () => ({high: 120, low: 100, close: 115}));
console.log(williamsR(bars));
JS
```

Линии −20 и −80 служат ориентирами. Индикатор не выставляет заявки. Передавайте свечи в хронологическом порядке.

## Локальная проверка

```sh
corepack enable
yarn install --immutable
yarn checks
```

MIT · [TradeJS](https://tradejs.dev)

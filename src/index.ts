import { defineIndicatorPlugin } from '@tradejs/core/config';
import type { Candle, IndicatorPluginEntry } from '@tradejs/types';
import { willr } from 'indicatorts';

const period = 14;
const key = 'indicatorTsWilliamsR14';
type Bar = Pick<Candle, 'high' | 'low' | 'close'>;

export function williamsR(data: readonly Bar[]): number | null {
  if (data.length < period) return null;
  const window = data.slice(-period);
  const highs: number[] = [],
    lows: number[] = [],
    closes: number[] = [];
  for (const { high, low, close } of window) {
    if (
      ![high, low, close].every(Number.isFinite) ||
      low > close ||
      close > high
    )
      return null;
    highs.push(high);
    lows.push(low);
    closes.push(close);
  }
  const value = willr(highs, lows, closes, { period }).at(-1);
  return value != null && Number.isFinite(value) ? value : null;
}

export const indicatorEntries: IndicatorPluginEntry[] = [
  {
    indicator: {
      id: key,
      label: 'Indicator TS · Williams %R (14)',
      periods: [period],
      enabled: false,
    },
    historyKey: key,
    compute: ({ data }) => williamsR(data),
    renderer: {
      shortName: 'Williams %R',
      minHeight: 120,
      figures: [
        { key, title: '%R (14)', type: 'line', color: '#38bdf8', lineWidth: 2 },
        {
          key: key + 'Upper',
          constant: -20,
          type: 'line',
          color: '#f59e0b',
          dashed: true,
        },
        {
          key: key + 'Lower',
          constant: -80,
          type: 'line',
          color: '#94a3b8',
          dashed: true,
        },
      ],
    },
  },
];

export default defineIndicatorPlugin({ indicatorEntries });

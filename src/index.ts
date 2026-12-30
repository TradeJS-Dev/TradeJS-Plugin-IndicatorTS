import { defineIndicatorPlugin } from '@tradejs/core/config';
import type { IndicatorPluginEntry } from '@tradejs/types';
import {
  williamsPeriod,
  chopPeriod,
  cmfPeriod,
  ulcerPeriod,
  kamaConfig,
  connorsConfig,
  stcConfig,
  vortexPeriod,
  chandelierPeriod,
} from './indicators';
import { chartValue, indicatorStream } from './streaming';

type LineEntry = IndicatorPluginEntry & {
  aiEnabled: true;
  stream: typeof indicatorStream;
};
export {
  williamsR,
  chandelierExit,
  vortex,
  schaffTrendCycle,
  connorsRsi,
  choppinessIndex,
  chaikinMoneyFlow,
  ulcerIndex,
  kama,
} from './indicators';

function lineIndicator({
  key,
  name,
  periods,
  paneId,
  minHeight = 120,
  unit,
  color,
  title = `(${periods.join(', ')}) `,
  guides = [],
}: {
  key: string;
  name: string;
  periods: number[];
  paneId?: string;
  minHeight?: number;
  unit: 'percent' | 'index' | 'ratio' | 'price';
  color: string;
  title?: string;
  guides?: ['Upper' | 'Lower' | 'Zero', number][];
}): LineEntry {
  const price = unit === 'price';
  return {
    indicator: {
      id: key,
      label: `Indicator TS · ${name} (${periods.join(', ')})`,
      periods,
      enabled: false,
    },
    historyKey: key,
    stream: indicatorStream,
    aiEnabled: true,
    aiFeatures: [
      {
        id: price ? key + 'ToClose' : key,
        version: 1,
        source: 'signal',
        path: 'additionalIndicators.baseContext.pluginIndicators.' + key,
        ...(price && {
          divideBy: 'additionalIndicators.baseContext.candle.close',
        }),
        role: 'input',
        scope: 'target',
        stationary: true,
        unit: price ? 'ratio' : unit,
        description:
          name +
          ' (' +
          periods.join(', ') +
          ')' +
          (price ? ' divided by the decision candle close' : ''),
      },
    ],
    compute: ({ data }) => chartValue(data, key),
    renderer: {
      paneId,
      shortName: name,
      minHeight,
      figures: [
        { key, title, type: 'line', color, lineWidth: 2 },
        ...guides.map(([label, constant]) => ({
          key: key + label,
          title: label + ' ',
          constant,
          type: 'line' as const,
          color: label === 'Upper' ? '#f59e0b' : '#94a3b8',
          dashed: true,
        })),
      ],
    },
  };
}

export const indicatorEntries: LineEntry[] = [
  lineIndicator({
    key: 'indicatorTsWilliamsR14',
    name: 'Williams %R',
    periods: [williamsPeriod],
    unit: 'percent',
    color: '#38bdf8',
    guides: [
      ['Upper', -20],
      ['Lower', -80],
    ],
  }),
  lineIndicator({
    key: 'indicatorTsChop14',
    name: 'CHOP',
    periods: [chopPeriod],
    unit: 'index',
    color: '#a78bfa',
    guides: [
      ['Upper', 61.8],
      ['Lower', 38.2],
    ],
  }),
  lineIndicator({
    key: 'indicatorTsCmf20',
    name: 'CMF',
    periods: [cmfPeriod],
    unit: 'ratio',
    color: '#14b8a6',
    guides: [['Zero', 0]],
  }),
  lineIndicator({
    key: 'indicatorTsUlcerIndex14',
    name: 'Ulcer Index',
    periods: [ulcerPeriod],
    unit: 'percent',
    color: '#f97316',
    title: `(${ulcerPeriod}), % `,
  }),
  lineIndicator({
    key: 'indicatorTsKama10',
    name: 'KAMA',
    periods: [kamaConfig.period, kamaConfig.fast, kamaConfig.slow],
    unit: 'price',
    color: '#fbbf24',
    paneId: 'candle_pane',
  }),
  lineIndicator({
    key: 'indicatorTsConnorsRsi',
    name: 'Connors RSI',
    periods: [
      connorsConfig.rsiPeriod,
      connorsConfig.streakRsiPeriod,
      connorsConfig.percentRankPeriod,
    ],
    unit: 'index',
    minHeight: 150,
    color: '#60a5fa',
    guides: [
      ['Upper', 90],
      ['Lower', 10],
    ],
  }),
  lineIndicator({
    key: 'indicatorTsVortexPlus14',
    name: 'Vortex +VI',
    periods: [vortexPeriod],
    unit: 'ratio',
    color: '#2dd4bf',
    paneId: 'indicatorTsVortex14',
  }),
  lineIndicator({
    key: 'indicatorTsVortexMinus14',
    name: 'Vortex −VI',
    periods: [vortexPeriod],
    unit: 'ratio',
    color: '#fb7185',
    paneId: 'indicatorTsVortex14',
  }),
  lineIndicator({
    key: 'indicatorTsStc',
    name: 'Schaff Trend Cycle',
    periods: [
      stcConfig.fast,
      stcConfig.slow,
      stcConfig.kPeriod,
      stcConfig.dPeriod,
    ],
    unit: 'index',
    minHeight: 150,
    color: '#c084fc',
    guides: [
      ['Upper', 75],
      ['Lower', 25],
    ],
  }),
  lineIndicator({
    key: 'indicatorTsChandelierLong22',
    name: 'Chandelier Exit Long',
    periods: [chandelierPeriod],
    unit: 'price',
    color: '#22d3ee',
    paneId: 'candle_pane',
  }),
  lineIndicator({
    key: 'indicatorTsChandelierShort22',
    name: 'Chandelier Exit Short',
    periods: [chandelierPeriod],
    unit: 'price',
    color: '#f472b6',
    paneId: 'candle_pane',
  }),
];

export default defineIndicatorPlugin({ indicatorEntries });

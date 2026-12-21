import type { LegendStats, RegionChoice } from './stats-data'
import { isChangeClear, legendShare, legendsByShare, percent, points, shareChange, stats } from './stats-data'

export type LegendMetric = 'picks' | 'change' | 'oneTricks'

type Metric = {
  label: string
  headline: (name: string) => string
  legends: (region: RegionChoice) => LegendStats[]
  amount: (legend: LegendStats, region: RegionChoice) => number
  text: (amount: number) => string
}

const fewestMains = 20
const mostPerSide = 8

function oneTrickShare(legend: LegendStats): number {
  return legend.oneTricks / Math.max(legend.mains, 1)
}

// rises first, then falls, the biggest of each in front
function movedLegends(region: RegionChoice): LegendStats[] {
  const size = (legend: LegendStats) => Math.abs(shareChange(legend, region))

  const moved = stats.legends
    .filter((legend) => isChangeClear(legend, region))
    .sort((left, right) => size(right) - size(left))

  const rises = moved.filter((legend) => shareChange(legend, region) > 0)
  const falls = moved.filter((legend) => shareChange(legend, region) < 0)

  return [...rises.slice(0, mostPerSide), ...falls.slice(0, mostPerSide)]
}

export const legendMetrics: Record<LegendMetric, Metric> = {
  picks: {
    label: 'Picks',
    headline: (name) => `${name}, most picked`,
    legends: legendsByShare,
    amount: legendShare,
    text: percent,
  },
  change: {
    label: 'Up and down',
    headline: (name) => `${name} pick rate since S${stats.season - 1}`,
    legends: movedLegends,
    amount: shareChange,
    text: points,
  },
  oneTricks: {
    label: 'One-tricks',
    headline: (name) => `of ${name} mains play little else`,
    legends: () =>
      stats.legends
        .filter(({ mains }) => mains >= fewestMains)
        .sort((left, right) => oneTrickShare(right) - oneTrickShare(left)),
    amount: oneTrickShare,
    text: (amount) => `${Math.round(amount * 100)}%`,
  },
}

const metricOrder: LegendMetric[] = ['picks', 'change', 'oneTricks']

export const metricOptions = metricOrder.map((value) => ({
  value,
  label: legendMetrics[value].label,
}))

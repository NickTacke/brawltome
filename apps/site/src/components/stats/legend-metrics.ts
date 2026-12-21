import type { LegendStats, RegionChoice } from './stats-data'
import { isChangeClear, legendShare, legendsByShare, percent, points, shareChange, stats } from './stats-data'

export type LegendMetric = 'change' | 'picks' | 'oneTricks'

type Metric = {
  label: string
  note: string
  // biggest first
  legends: (region: RegionChoice) => LegendStats[]
  amount: (legend: LegendStats, region: RegionChoice) => number
  text: (amount: number) => string
}

const fewestMains = 50
const fewestOneTrickLegends = 10
const mostPerSide = 8

export function hasOneTrickShare(legend: LegendStats): boolean {
  return legend.mains >= fewestMains
}

export function oneTrickShare(legend: LegendStats): number {
  return legend.oneTricks / Math.max(legend.mains, 1)
}

export function wholePercent(share: number): string {
  return `${Math.round(share * 100)}%`
}

function movedLegends(region: RegionChoice): LegendStats[] {
  const size = (legend: LegendStats) => Math.abs(shareChange(legend, region))

  return stats.legends.filter((legend) => isChangeClear(legend, region)).sort((left, right) => size(right) - size(left))
}

export const legendMetrics: Record<LegendMetric, Metric> = {
  change: {
    label: 'Up and down',
    note: `Pick rate change since Season ${stats.season - 1}`,
    legends: movedLegends,
    amount: shareChange,
    text: points,
  },
  picks: {
    label: 'Pick rate',
    note: 'Pick rate',
    legends: legendsByShare,
    amount: legendShare,
    text: percent,
  },
  oneTricks: {
    label: 'One-tricks',
    note: 'Mains who play little else,',
    legends: () =>
      stats.legends.filter(hasOneTrickShare).sort((left, right) => oneTrickShare(right) - oneTrickShare(left)),
    amount: oneTrickShare,
    text: wholePercent,
  },
}

export function risesAndFalls(legends: LegendStats[], region: RegionChoice): LegendStats[] {
  const rises = legends.filter((legend) => shareChange(legend, region) > 0)
  const falls = legends.filter((legend) => shareChange(legend, region) < 0)

  return [...rises.slice(0, mostPerSide), ...falls.slice(0, mostPerSide)]
}

// early in a season too few players have enough games to call anyone a one-trick
const isOneTricksReady = stats.legends.filter(hasOneTrickShare).length >= fewestOneTrickLegends
const shownMetrics: LegendMetric[] = isOneTricksReady ? ['change', 'picks', 'oneTricks'] : ['change', 'picks']

export const metricOptions = shownMetrics.map((value) => ({ value, label: legendMetrics[value].label }))

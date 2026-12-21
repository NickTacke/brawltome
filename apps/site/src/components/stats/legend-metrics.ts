import type { LegendStats, RegionChoice } from './stats-data'
import { isChangeClear, shareChange, stats } from './stats-data'

const fewestMains = 50
const mostPerSide = 8

// early in a season too few players have enough games to call anyone a one-trick
export function hasOneTrickShare(legend: LegendStats): boolean {
  return legend.mains >= fewestMains
}

export function oneTrickShare(legend: LegendStats): number {
  return legend.oneTricks / Math.max(legend.mains, 1)
}

// every legend that clearly moved, the biggest move first
export function movedLegends(region: RegionChoice): LegendStats[] {
  const size = (legend: LegendStats) => Math.abs(shareChange(legend, region))

  return stats.legends.filter((legend) => isChangeClear(legend, region)).sort((left, right) => size(right) - size(left))
}

export function risesAndFalls(legends: LegendStats[], region: RegionChoice) {
  const rises = legends.filter((legend) => shareChange(legend, region) > 0)
  const falls = legends.filter((legend) => shareChange(legend, region) < 0)

  return { rises: rises.slice(0, mostPerSide), falls: falls.slice(0, mostPerSide) }
}

import type { SeasonLegendContract, SeasonLegendsContract } from '@brawltome/contracts'
import type { RegionChoice } from './stats-regions'

export type SeasonLegends = NonNullable<SeasonLegendsContract>
export type LegendStats = SeasonLegendContract
type Picks = LegendStats['picks'][number]

const mostPerSide = 8
const widestTrustedEdgeMargin = 0.03
const fewestTrustedPlayers = 30

// a region with too few players shows the global picks instead
export function pickScope({ scopes }: SeasonLegends, region: RegionChoice): RegionChoice {
  return scopes.some(({ scope }) => scope === region) ? region : 'all'
}

export function playersIn({ scopes }: SeasonLegends, scope: RegionChoice): number {
  return scopes.find((entry) => entry.scope === scope)?.players ?? 0
}

function picksOf({ picks }: LegendStats, scope: RegionChoice): Picks | undefined {
  return picks.find((entry) => entry.scope === scope)
}

export function legendShare(legend: LegendStats, scope: RegionChoice): number {
  return picksOf(legend, scope)?.share ?? 0
}

export function legendsByShare({ legends }: SeasonLegends, scope: RegionChoice): LegendStats[] {
  return legends.toSorted((left, right) => legendShare(right, scope) - legendShare(left, scope))
}

export function weaponsOf({ legends }: SeasonLegends): string[] {
  return [...new Set(legends.flatMap(({ weapons }) => weapons))].sort()
}

// false in the first season we followed, and when too few players were seen last season
export function hasLastSeason({ legends }: SeasonLegends): boolean {
  return legends.some(({ picks }) => picks.some(({ lastShare }) => lastShare !== null))
}

export function lastShare(legend: LegendStats, scope: RegionChoice): number | null {
  return picksOf(legend, scope)?.lastShare ?? null
}

export function shareChange(legend: LegendStats, scope: RegionChoice): number {
  const last = lastShare(legend, scope)

  return last === null ? 0 : legendShare(legend, scope) - last
}

export function isChangeClear(legend: LegendStats, scope: RegionChoice): boolean {
  return Math.abs(shareChange(legend, scope)) > (picksOf(legend, scope)?.changeMargin ?? 0)
}

// the legends that clearly moved, the biggest move first
export function risesAndFalls({ legends }: SeasonLegends, scope: RegionChoice) {
  const size = (legend: LegendStats) => Math.abs(shareChange(legend, scope))
  const moved = legends.filter((legend) => isChangeClear(legend, scope)).sort((left, right) => size(right) - size(left))

  return {
    rises: moved.filter((legend) => shareChange(legend, scope) > 0).slice(0, mostPerSide),
    falls: moved.filter((legend) => shareChange(legend, scope) < 0).slice(0, mostPerSide),
  }
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

// from last season's pick rate to this one's
export function fromTo(legend: LegendStats, scope: RegionChoice): string {
  return `${((lastShare(legend, scope) ?? 0) * 100).toFixed(1)} → ${percent(legendShare(legend, scope))}`
}

export function pickRateNote(legend: LegendStats, scope: RegionChoice): string {
  const last = lastShare(legend, scope)

  if (last === null) {
    return 'this season'
  }

  return isChangeClear(legend, scope) ? `was ${percent(last)}` : `was ${percent(last)}, too close to call`
}

type WinNumbers = Pick<LegendStats, 'players' | 'winRate' | 'winEdge' | 'winEdgeMargin'>

export function hasEnoughGames({ players, winEdgeMargin }: Pick<WinNumbers, 'players' | 'winEdgeMargin'>): boolean {
  return players >= fewestTrustedPlayers && winEdgeMargin < widestTrustedEdgeMargin
}

// a legend's win rate says as much about who plays it, so it is only read against the same players' own
export function winRateNote(legend: WinNumbers): string {
  if (!hasEnoughGames(legend)) {
    return 'too few games to compare yet'
  }

  if (Math.abs(legend.winEdge) <= legend.winEdgeMargin) {
    return 'about what the same players win overall'
  }

  return `the same players win ${Math.round((legend.winRate - legend.winEdge) * 100)}% overall`
}

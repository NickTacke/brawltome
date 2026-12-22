import type { LegendPicksContract, PickedLegendContract } from '@brawltome/contracts'
import { formatGrouped } from '../player/player-format'
import type { RegionChoice } from './stats-regions'

export type SeasonLegends = NonNullable<LegendPicksContract>
export type LegendStats = PickedLegendContract
export type LegendChange = LegendStats['changes'][number]

const mostPerSide = 8
const widestTrustedEdgeMargin = 0.03
const fewestTrustedPlayers = 30

type Scopes = ReadonlyArray<{ scope: RegionChoice }>

// a region with too few players shows the global numbers instead
export function scopeFor(scopes: Scopes, region: RegionChoice): RegionChoice {
  return scopes.some(({ scope }) => scope === region) ? region : 'all'
}

export function legendShare({ picks }: LegendStats, scope: RegionChoice): number {
  return picks.find((entry) => entry.scope === scope)?.share ?? 0
}

export function legendsByShare({ legends }: SeasonLegends, scope: RegionChoice): LegendStats[] {
  return legends.toSorted((left, right) => legendShare(right, scope) - legendShare(left, scope))
}

export function weaponsOf({ legends }: SeasonLegends): string[] {
  return [...new Set(legends.flatMap(({ weapons }) => weapons))].sort()
}

// false in the first season we followed, and while too few players were seen in both
export function hasLastSeason({ changeScopes }: SeasonLegends): boolean {
  return changeScopes.length > 0
}

export function changeIn({ changes }: LegendStats, scope: RegionChoice): LegendChange | undefined {
  return changes.find((entry) => entry.scope === scope)
}

export function shareChange(legend: LegendStats, scope: RegionChoice): number {
  const change = changeIn(legend, scope)

  return change ? change.to - change.from : 0
}

export function isChangeClear({ from, to, margin }: LegendChange): boolean {
  return Math.abs(to - from) > margin
}

// the legends that clearly moved, the biggest move first
export function risesAndFalls({ legends }: SeasonLegends, scope: RegionChoice) {
  const size = (legend: LegendStats) => Math.abs(shareChange(legend, scope))

  const moved = legends
    .filter((legend) => {
      const change = changeIn(legend, scope)

      return change !== undefined && isChangeClear(change)
    })
    .sort((left, right) => size(right) - size(left))

  return {
    rises: moved.filter((legend) => shareChange(legend, scope) > 0).slice(0, mostPerSide),
    falls: moved.filter((legend) => shareChange(legend, scope) < 0).slice(0, mostPerSide),
  }
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

// from last season's pick rate to this one's
export function fromTo({ from, to }: LegendChange): string {
  return `${(from * 100).toFixed(1)} → ${percent(to)}`
}

// how many of all diamond players the picks are from. everybody can be a few more than the ladder knew of
export function pickSampleText({ scopes }: SeasonLegends, scope: RegionChoice): string {
  const { players = 0, ladderPlayers = 0 } = scopes.find((entry) => entry.scope === scope) ?? {}

  return players < ladderPlayers
    ? `${formatGrouped(players)} of ${formatGrouped(ladderPlayers)} Diamond players`
    : `all ${formatGrouped(players)} Diamond players`
}

export function changeSampleText({ changeScopes }: SeasonLegends, scope: RegionChoice): string {
  const players = changeScopes.find((entry) => entry.scope === scope)?.players ?? 0

  return `the same ${formatGrouped(players)} Diamond players`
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

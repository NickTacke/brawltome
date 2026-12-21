import { formatGrouped } from '../player/player-format'
import { regionOptions } from '../regions'
import { sum } from './ladder'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import sample from './sample.json'

export type RegionChoice = RankedRegion | 'all'
export type LadderMode = '1v1' | '2v2' | 'solo'

// one entry per 10 elo from 200 up, the last one holds everyone above
export type Ladder = { players: number[]; games: number[]; wins: number[] }

type SeasonChange = { last: number; margin: number }

export type LegendStats = {
  key: string
  name: string
  weapons: [string, string]
  pickShare: number
  winRate: number
  // how far that is from what the same players usually win
  winEdge: number
  winEdgeMargin: number
  regionShare: Record<RankedRegion, number>
  lastSeason: Record<RegionChoice, SeasonChange>
  mains: number
  oneTricks: number
}

export type Climber = {
  id: number
  name: string
  legend: string | null
  region: RankedRegion
  fromRating: number
  toRating: number
  // places on the region's own ladder
  fromPlace: number
  toPlace: number
}

type Stats = {
  season: number
  players: number
  regionPlayers: Record<RankedRegion, number>
  legends: LegendStats[]
  weapons: string[]
  modes: Record<LadderMode, Record<RankedRegion, Ladder>>
  // ranked 1v1 games by utc hour over the last day, among the top 1,000
  hours: Record<RankedRegion, number[]>
  // most elo gained over the last day, by those in a region's top 1,000 at both ends of it
  climbers: Record<RankedRegion, Climber[]>
}

export const stats = sample as unknown as Stats
export const legendByKey = new Map(stats.legends.map((legend) => [legend.key, legend]))

const fewestRegionPlayers = 400
const widestTrustedEdgeMargin = 0.03

export const coveredRegions = statsRegions.filter((region) => stats.regionPlayers[region] >= fewestRegionPlayers)

// a region with too few players shows the global picks instead
export function pickRegion(region: RegionChoice): RegionChoice {
  return region === 'all' || coveredRegions.includes(region) ? region : 'all'
}

export function regionsIn(region: RegionChoice): readonly RankedRegion[] {
  return region === 'all' ? statsRegions : [region]
}

function addUp(columns: number[][]): number[] {
  return (columns[0] ?? []).map((_, step) => sum(columns.map((column) => column[step] ?? 0)))
}

export function ladderOf(mode: LadderMode, region: RegionChoice): Ladder {
  const ladders = regionsIn(region).map((key) => stats.modes[mode][key])

  return {
    players: addUp(ladders.map(({ players }) => players)),
    games: addUp(ladders.map(({ games }) => games)),
    wins: addUp(ladders.map(({ wins }) => wins)),
  }
}

export function biggestClimbers(region: RegionChoice, count: number): Climber[] {
  const gainOf = ({ fromRating, toRating }: Climber) => toRating - fromRating

  return regionsIn(region)
    .flatMap((key) => stats.climbers[key])
    .sort((left, right) => gainOf(right) - gainOf(left))
    .slice(0, count)
}

export const regionsBySize = regionOptions
  .map((option) => ({ ...option, players: sum(ladderOf('1v1', option.value).players) }))
  .sort((left, right) => right.players - left.players)
  .map(({ players, ...option }) => ({ ...option, detail: formatGrouped(players) }))

export function legendShare(legend: LegendStats, region: RegionChoice): number {
  return region === 'all' ? legend.pickShare : legend.regionShare[region]
}

export function legendsByShare(region: RegionChoice): LegendStats[] {
  return [...stats.legends].sort((left, right) => legendShare(right, region) - legendShare(left, region))
}

export function shareChange(legend: LegendStats, region: RegionChoice): number {
  return legendShare(legend, region) - legend.lastSeason[region].last
}

export function isChangeClear(legend: LegendStats, region: RegionChoice): boolean {
  return Math.abs(shareChange(legend, region)) > legend.lastSeason[region].margin
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

// from last season's pick rate to this one's
export function fromTo(legend: LegendStats, region: RegionChoice): string {
  return `${(legend.lastSeason[region].last * 100).toFixed(1)} → ${percent(legendShare(legend, region))}`
}

export function hasEnoughGames({ winEdgeMargin }: Pick<LegendStats, 'winEdgeMargin'>): boolean {
  return winEdgeMargin < widestTrustedEdgeMargin
}

// a legend's win rate says as much about who plays it, so it is only read against the same players' own
export function winRateNote({ winRate, winEdge, winEdgeMargin }: LegendStats): string {
  if (!hasEnoughGames({ winEdgeMargin })) {
    return 'too few games to compare yet'
  }

  if (Math.abs(winEdge) <= winEdgeMargin) {
    return 'about what the same players win overall'
  }

  return `the same players win ${Math.round((winRate - winEdge) * 100)}% overall`
}

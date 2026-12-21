import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import sample from './sample.json'

export type RegionChoice = RankedRegion | 'all'
export type LadderMode = '1v1' | '2v2' | 'solo'

// one entry per 10 elo from 700 up, the last one holds everyone above
export type Ladder = { players: number[]; games: number[]; wins: number[] }

type SeasonChange = { last: number; margin: number }

export type LegendStats = {
  key: string
  name: string
  weapons: [string, string]
  pickShare: number
  winEdge: number
  winEdgeMargin: number
  regionShare: Record<RankedRegion, number>
  lastSeason: Record<RegionChoice, SeasonChange>
  mains: number
  oneTricks: number
}

type Stats = {
  season: number
  players: number
  regionPlayers: Record<RankedRegion, number>
  legends: LegendStats[]
  weapons: string[]
  oneTrickShare: number
  modes: Record<LadderMode, Record<RankedRegion, Ladder>>
  // players by games so far, in the steps of gamesPlayedLabels
  gamesPlayed: Record<RankedRegion, number[]>
  // the elo of the 100th player
  top100: Record<RankedRegion, number>
  // ranked 1v1 games by utc hour over the last day, among the top 1,000
  hours: Record<RankedRegion, number[]>
}

export const stats = sample as unknown as Stats
export const legendByKey = new Map(stats.legends.map((legend) => [legend.key, legend]))
export const gamesPlayedLabels = ['1–10', '11–20', '21–50', '51–100', '101–200', '201+']

const fewestRegionPlayers = 100
const widestTrustedEdgeMargin = 0.03

export const coveredRegions = statsRegions.filter((region) => stats.regionPlayers[region] >= fewestRegionPlayers)

// a region with too few players shows the global picks instead
export function pickRegion(region: RegionChoice): RegionChoice {
  return region === 'all' || coveredRegions.includes(region) ? region : 'all'
}

export function regionsIn(region: RegionChoice): readonly RankedRegion[] {
  return region === 'all' ? statsRegions : [region]
}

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

// every pick counts for both of the legend's weapons
export function weaponShare(weapon: string, region: RegionChoice): number {
  return stats.legends
    .filter((legend) => legend.weapons.includes(weapon))
    .reduce((sum, legend) => sum + legendShare(legend, region), 0)
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

export function points(edge: number): string {
  return `${edge > 0 ? '+' : edge < 0 ? '−' : ''}${Math.abs(edge * 100).toFixed(1)}`
}

export function isEdgeClear(legend: LegendStats): boolean {
  return Math.abs(legend.winEdge) > legend.winEdgeMargin && legend.winEdgeMargin < widestTrustedEdgeMargin
}

import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import sample from './sample.json'

export type RegionChoice = RankedRegion | 'all'

export type LegendStats = {
  key: string
  name: string
  weapons: [string, string]
  pickShare: number
  winEdge: number
  winEdgeMargin: number
  regionShare: Record<RankedRegion, number>
  regionMargin: Record<RankedRegion, number>
}

type Stats = {
  season: number
  players: number
  regionPlayers: Record<RankedRegion, number>
  // each region's part of all Platinum and Diamond players
  regionWeight: Record<RankedRegion, number>
  legends: LegendStats[]
  weapons: string[]
  // players per 10 elo from 700 up, the last one holds everyone above
  ladder: Record<RankedRegion, number[]>
  ladderGames: Record<RankedRegion, number>
}

export const stats = sample as unknown as Stats
export const legendByKey = new Map(stats.legends.map((legend) => [legend.key, legend]))

const fewestRegionPlayers = 100
const widestTrustedEdgeMargin = 0.03

export const coveredRegions = statsRegions.filter((region) => stats.regionPlayers[region] >= fewestRegionPlayers)

export function legendShare(legend: LegendStats, region: RegionChoice): number {
  return region === 'all' ? legend.pickShare : legend.regionShare[region]
}

export function legendsByShare(region: RegionChoice): LegendStats[] {
  return [...stats.legends].sort((left, right) => legendShare(right, region) - legendShare(left, region))
}

// every pick counts for both of the legend's weapons
export function weaponShare(weapon: string, region: RegionChoice): number {
  return stats.legends
    .filter((legend) => legend.weapons.includes(weapon))
    .reduce((sum, legend) => sum + legendShare(legend, region), 0)
}

// a region with too few players shows the global picks instead
export function pickRegion(region: RegionChoice): RegionChoice {
  return region === 'all' || coveredRegions.includes(region) ? region : 'all'
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

export function points(edge: number): string {
  return `${edge > 0 ? '+' : edge < 0 ? '−' : ''}${Math.abs(edge * 100).toFixed(1)}`
}

function elsewhereShare(legend: LegendStats, region: RankedRegion): number {
  const weight = stats.regionWeight[region]

  return (legend.pickShare - weight * legend.regionShare[region]) / (1 - weight)
}

// 1.3 margins and a real share keep one-player favourites out
export function isRegionFavourite(legend: LegendStats, region: RankedRegion): boolean {
  const share = legend.regionShare[region]

  return share >= 0.01 && share - elsewhereShare(legend, region) > legend.regionMargin[region] * 1.3
}

export function isEdgeClear(legend: LegendStats): boolean {
  return Math.abs(legend.winEdge) > legend.winEdgeMargin && legend.winEdgeMargin < widestTrustedEdgeMargin
}

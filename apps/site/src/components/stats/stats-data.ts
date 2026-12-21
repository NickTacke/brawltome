import type { RankedRegion } from './regions'
import sample from './sample.json'

export type EloBand = 0 | 1 | 2 | 3
export type BestPlayer = {
  region: string
  brawlhallaId: number
  name: string
  rating: number
  games: number
  wins: number
}

export type LegendStats = {
  key: string
  name: string
  weapons: [string, string]
  pickShare: number
  games: number
  mains: number
  regulars: number
  winEdge: number
  winEdgeMargin: number
  regionShare: Record<RankedRegion, number>
  regionMargin: Record<RankedRegion, number>
  eloShare: [number, number, number, number]
  koShare: { weapons: [number, number]; unarmed: number }
  bestPlayers: BestPlayer[]
  pairs: Array<{ key: string; players: number; times: number }>
}

export type WeaponStats = {
  name: string
  secondsPerKo: number
  regionShare: Record<RankedRegion, number>
  eloShare: [number, number, number, number]
  legends: string[]
}

export type SamplePlayer = {
  brawlhallaId: number
  name: string
  region: string
  rating: number
  games: number
  legends: Record<string, [number, number]>
}

type Stats = {
  season: number
  players: number
  games: number
  legends: LegendStats[]
  weapons: WeaponStats[]
  samplePlayers: SamplePlayer[]
  // players per 10 elo from 700 up, the last one holds everyone above
  ladder: Record<RankedRegion, number[]>
  weaponKings: Array<{ weapon: string; name: string; brawlhallaId: number; kos: number }>
}

export const stats = sample as unknown as Stats
export const legendByKey = new Map(stats.legends.map((legend) => [legend.key, legend]))
export const eloBandLabels = ['Below 2000', '2000+', '2200+', '2400+'] as const

const regionCount = 9
const widestTrustedEdgeMargin = 0.02

// a weapon's part of the picks: every pick is split over the legend's two weapons by the time each is held
export function weaponShare(weapon: WeaponStats, region: RankedRegion | 'all', band: EloBand | null): number {
  if (region !== 'all') {
    return weapon.regionShare[region]
  }

  if (band !== null) {
    return weapon.eloShare[band]
  }

  return Object.values(weapon.regionShare).reduce((sum, share) => sum + share, 0) / regionCount
}

export function percent(share: number): string {
  return `${(share * 100).toFixed(1)}%`
}

export function points(edge: number): string {
  return `${edge > 0 ? '+' : edge < 0 ? '−' : ''}${Math.abs(edge * 100).toFixed(1)}`
}

export function elsewhereShare(legend: LegendStats, region: RankedRegion): number {
  return (legend.pickShare * regionCount - legend.regionShare[region]) / (regionCount - 1)
}

export function regionLift(legend: LegendStats, region: RankedRegion): number {
  return legend.regionShare[region] / Math.max(elsewhereShare(legend, region), 0.0005)
}

// 1.3 margins and a real share keep one-player favourites out
export function isRegionFavourite(legend: LegendStats, region: RankedRegion): boolean {
  const share = legend.regionShare[region]

  return share >= 0.01 && share - elsewhereShare(legend, region) > legend.regionMargin[region] * 1.3
}

export function isEdgeClear(legend: LegendStats): boolean {
  return Math.abs(legend.winEdge) > legend.winEdgeMargin && legend.winEdgeMargin < widestTrustedEdgeMargin
}

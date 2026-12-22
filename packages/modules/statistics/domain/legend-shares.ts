import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { confidenceFactor } from './legend-wins'
import type { PickSample, ShareEstimate } from './pick-sample'
import { estimateShare } from './pick-sample'

export type LegendScope = 'all' | RankedRegion
export type ScopeShare = { scope: LegendScope; share: number; lastShare: number | null; changeMargin: number | null }

// with fewer players a region's own shares swing on a handful of them
export const regionPlayersFloor = 400

// fewer than this can't stand for their region in the worldwide share either
const weighedPlayersFloor = 5

export type SeasonSamples = {
  current: PickSample
  // null when too few players were collected last season to compare with
  last: PickSample | null
  // players on the ladder per region, as some regions are collected far more fully than others
  ladderPlayers: ReadonlyMap<RankedRegion, number>
}

function playersIn(sample: PickSample, region: RankedRegion): number {
  return sample.playersByRegion.get(region) ?? 0
}

function hasPlayersInBoth({ current, last }: SeasonSamples, region: RankedRegion, floor: number): boolean {
  return playersIn(current, region) >= floor && (last === null || playersIn(last, region) >= floor)
}

export function regionsWithOwnShares(samples: SeasonSamples): RankedRegion[] {
  return rankedRegions.filter((region) => hasPlayersInBoth(samples, region, regionPlayersFloor))
}

export type RegionWeight = { region: RankedRegion; weight: number }

export function regionWeights(samples: SeasonSamples): RegionWeight[] {
  const regions = rankedRegions.filter((region) => hasPlayersInBoth(samples, region, weighedPlayersFloor))
  const total = regions.reduce((sum, region) => sum + (samples.ladderPlayers.get(region) ?? 0), 0)

  return regions.map((region) => ({ region, weight: (samples.ladderPlayers.get(region) ?? 0) / Math.max(total, 1) }))
}

export function worldwideShare(sample: PickSample, legendId: number, weights: RegionWeight[]): ShareEstimate {
  const estimates = weights.map(({ region, weight }) => ({ weight, ...estimateShare(sample, legendId, region) }))

  return {
    // the weights can add up to a hair over one
    share: Math.min(
      estimates.reduce((sum, { weight, share }) => sum + weight * share, 0),
      1,
    ),
    variance: estimates.reduce((sum, { weight, variance }) => sum + weight * weight * variance, 0),
  }
}

function scopeShare(scope: LegendScope, current: ShareEstimate, last: ShareEstimate | null): ScopeShare {
  return {
    scope,
    share: current.share,
    lastShare: last?.share ?? null,
    changeMargin: last && confidenceFactor * Math.sqrt(current.variance + last.variance),
  }
}

export function legendShares(samples: SeasonSamples, legendId: number): ScopeShare[] {
  const { current, last } = samples
  const weights = regionWeights(samples)

  const worldwide = scopeShare(
    'all',
    worldwideShare(current, legendId, weights),
    last && worldwideShare(last, legendId, weights),
  )

  const regional = regionsWithOwnShares(samples).map((region) =>
    scopeShare(region, estimateShare(current, legendId, region), last && estimateShare(last, legendId, region)),
  )

  return [worldwide, ...regional]
}

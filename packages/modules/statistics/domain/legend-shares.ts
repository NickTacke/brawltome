import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import type { PickSample, ShareEstimate } from './pick-sample'
import { estimateShare } from './pick-sample'

export type LegendScope = 'all' | RankedRegion
export type ScopeShare = { scope: LegendScope; share: number }

// with fewer players a region's own shares swing on a handful of them
export const regionPlayersFloor = 400

// fewer than this can't stand for their region in the worldwide share either
const weighedPlayersFloor = 5

export type SeasonSamples = {
  current: PickSample
  // players on the ladder per region, as some regions are collected far more fully than others
  ladderPlayers: ReadonlyMap<RankedRegion, number>
}

function regionsFrom({ current }: SeasonSamples, playersFloor: number): RankedRegion[] {
  return rankedRegions.filter((region) => (current.playersByRegion.get(region) ?? 0) >= playersFloor)
}

export function regionsWithOwnShares(samples: SeasonSamples): RankedRegion[] {
  return regionsFrom(samples, regionPlayersFloor)
}

export type RegionWeight = { region: RankedRegion; weight: number }

export function regionWeights(samples: SeasonSamples): RegionWeight[] {
  const regions = regionsFrom(samples, weighedPlayersFloor)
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

export function legendShares(samples: SeasonSamples, legendId: number): ScopeShare[] {
  const { current } = samples
  const worldwide = worldwideShare(current, legendId, regionWeights(samples))

  const regional = regionsWithOwnShares(samples).map((region) => ({
    scope: region,
    share: estimateShare(current, legendId, region).share,
  }))

  return [{ scope: 'all', share: worldwide.share }, ...regional]
}

import type { RankedRegion } from '@brawltome/game-data/ranked'
import type { SeasonPicks } from '@brawltome/player'
import type { LegendScope } from './legend-shares'
import { regionsWithOwnShares, regionWeights, worldwideShare } from './legend-shares'
import { confidenceFactor } from './legend-wins'
import type { PickSample, ShareEstimate } from './pick-sample'
import { estimateShare, samplePicks, sampleShares, sharesOf } from './pick-sample'

export type ScopeChange = { scope: LegendScope; from: number; to: number; margin: number }

export type ChangeSamples = {
  from: PickSample
  to: PickSample
  // how far each player moved, which varies far less than what they play
  moves: PickSample
}

function movesOf(before: SeasonPicks, now: SeasonPicks): Map<number, number> {
  const from = sharesOf(before)
  const to = sharesOf(now)
  const legendIds = new Set([...from.keys(), ...to.keys()])

  return new Map([...legendIds].map((legendId) => [legendId, (to.get(legendId) ?? 0) - (from.get(legendId) ?? 0)]))
}

// only players seen in both seasons. early in a season other people hold a rank than at the end of the last one, and
// comparing everybody would show who got there as a change in what they play
export function sampleChanges(current: SeasonPicks[], last: SeasonPicks[]): ChangeSamples {
  const lastById = new Map(last.map((picks) => [picks.brawlhallaId, picks]))

  const pairs = current.flatMap((now) => {
    const before = lastById.get(now.brawlhallaId)

    // a player who moved to another region counts for the one they play in now
    return before ? [{ now, before: { ...before, region: now.region } }] : []
  })

  return {
    from: samplePicks(pairs.map(({ before }) => before)),
    to: samplePicks(pairs.map(({ now }) => now)),
    moves: sampleShares(pairs.map(({ before, now }) => ({ region: now.region, shares: movesOf(before, now) }))),
  }
}

export function legendChanges(
  { from, to, moves }: ChangeSamples,
  ladderPlayers: ReadonlyMap<RankedRegion, number>,
  legendId: number,
): ScopeChange[] {
  // every sample holds the same players, so one of them tells which regions count
  const samples = { current: to, last: null, ladderPlayers }
  const weights = regionWeights(samples)

  const changeIn = (scope: LegendScope, estimate: (sample: PickSample) => ShareEstimate): ScopeChange => ({
    scope,
    from: estimate(from).share,
    to: estimate(to).share,
    margin: confidenceFactor * Math.sqrt(estimate(moves).variance),
  })

  return [
    changeIn('all', (sample) => worldwideShare(sample, legendId, weights)),
    ...regionsWithOwnShares(samples).map((region) =>
      changeIn(region, (sample) => estimateShare(sample, legendId, region)),
    ),
  ]
}

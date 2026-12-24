import type { RegionLadderContract } from '@brawltome/contracts'

// everyone who stands between this rating and the next step
export type RatingStep = { rating: number; players: number; games: number; wins: number }

const nobody = { players: 0, games: 0, wins: 0 }

function addUp(steps: readonly RatingStep[]): Map<number, RatingStep> {
  const byRating = new Map<number, RatingStep>()

  for (const { rating, players, games, wins } of steps) {
    const sum = byRating.get(rating) ?? nobody

    byRating.set(rating, {
      rating,
      players: sum.players + players,
      games: sum.games + games,
      wins: sum.wins + wins,
    })
  }

  return byRating
}

// four digits however small it is, so the best of a big ladder isn't at 0
function percentOf(part: number, total: number): number {
  return Number(((part / total) * 100).toPrecision(4))
}

// several regions add up to one ladder. a rating nobody has stays in, so a caller can look up any rating
export function ladderShares(
  steps: readonly RatingStep[],
  stepSize: number,
): Pick<RegionLadderContract, 'players' | 'steps'> {
  const byRating = addUp(steps)

  if (byRating.size === 0) {
    return { players: 0, steps: [] }
  }

  const total = steps.reduce((sum, { players }) => sum + players, 0)
  const lowest = Math.min(...byRating.keys())
  const highest = Math.max(...byRating.keys())
  const shares: RegionLadderContract['steps'] = []
  let playersFromHere = 0

  for (let rating = highest; rating >= lowest; rating -= stepSize) {
    const step = byRating.get(rating) ?? { ...nobody, rating }

    playersFromHere += step.players
    shares.push({ ...step, topPercent: percentOf(playersFromHere, total) })
  }

  return { players: total, steps: shares.reverse() }
}

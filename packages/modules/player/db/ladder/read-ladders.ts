import type {
  LadderModeContract,
  RankedLadderContract,
  RankedLaddersContract,
  SeasonStartContract,
} from '@brawltome/contracts'
import { ladderModes } from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import type { RankedRegion } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import { firstDetectedSeason } from '../../domain/season-starts'
import type { LadderStep } from './read-steps'
import { ladderRatingStep, readLadderSteps } from './read-steps'

// these ladders always have as many steps, so the last one, 2490, has everyone above it too
const ladderLowestRating = 200
const ladderStepCount = 230

function stepOf(rating: number): number {
  const step = (rating - ladderLowestRating) / ladderRatingStep

  return Math.min(Math.max(step, 0), ladderStepCount - 1)
}

function ladderOf(mode: LadderModeContract, region: RankedRegion, steps: LadderStep[]): RankedLadderContract {
  const ladder = {
    mode,
    region,
    players: Array.from({ length: ladderStepCount }, () => 0),
    games: Array.from({ length: ladderStepCount }, () => 0),
    wins: Array.from({ length: ladderStepCount }, () => 0),
  }

  for (const { rating, players, games, wins } of steps) {
    const step = stepOf(rating)

    ladder.players[step] += players
    ladder.games[step] += games
    ladder.wins[step] += wins
  }

  return ladder
}

// null until a season start has been detected, because before that any standing could be from an older season
export async function readRankedLadders(
  database: Database,
  seasons: SeasonStartContract[],
): Promise<RankedLaddersContract> {
  const current = seasons.at(-1)

  if (!current || current.season < firstDetectedSeason) {
    return null
  }

  const ladders: RankedLadderContract[] = []

  // one mode at a time, as each read scans a whole table and holds one of the pool's connections
  for (const mode of ladderModes) {
    const steps = await readLadderSteps(database, mode, current.startsAt)

    for (const region of rankedRegions) {
      ladders.push(
        ladderOf(
          mode,
          region,
          steps.filter((step) => step.region === region),
        ),
      )
    }
  }

  return { ...current, lowestRating: ladderLowestRating, ratingStep: ladderRatingStep, ladders }
}

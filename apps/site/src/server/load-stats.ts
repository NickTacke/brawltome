import type { DayClimbersContract, HourlyGamesContract, SeasonLegendsContract } from '@brawltome/contracts'
import { dayClimbersSchema, hourlyGamesSchema, rankedLaddersSchema, seasonLegendsSchema } from '@brawltome/contracts'
import { lowestRating, ratingStep, regionLadderOf } from '../components/stats/ladder'
import type { Ladders } from '../components/stats/stats-regions'
import { readApi } from './api'
import { cachedRead } from './cached-read'
import { optionalRead } from './optional-read'

export type StatsPageData = {
  ladders: Ladders
  // each of these is one section, which stays away when its read failed
  legends: SeasonLegendsContract
  hours: HourlyGamesContract | null
  climbers: DayClimbersContract | null
}

// the api keeps its answers for longer, so a short copy here only saves the trip. the retry counts from the start of a
// read, so it has to outlast the longest one
const cacheTimes = { freshMs: 60_000, retryMs: 30_000 }

// the page counts in these steps, and any other would shift every number on it
async function readLadders(): Promise<Ladders | null> {
  const answer = await readApi('/ladders', rankedLaddersSchema, 'load the ladders')

  if (!answer) {
    return null
  }

  if (answer.lowestRating !== lowestRating || answer.ratingStep !== ratingStep) {
    throw new Error('load the ladders: other rating steps than the page counts in')
  }

  return { season: answer.season, startsAt: answer.startsAt, ladders: answer.ladders.map(regionLadderOf) }
}

export function createStatsLoader(): () => Promise<StatsPageData> {
  const loadLadders = cachedRead(readLadders, cacheTimes)

  const loadLegends = cachedRead(
    () => readApi('/legends/season', seasonLegendsSchema, "load the season's legends", optionalRead),
    cacheTimes,
  )

  const loadHours = cachedRead(
    () => readApi('/hourly-games', hourlyGamesSchema, 'load the hourly games', optionalRead),
    cacheTimes,
  )

  const loadClimbers = cachedRead(
    () => readApi('/climbers', dayClimbersSchema, 'load the climbers', optionalRead),
    cacheTimes,
  )

  return async () => {
    const [ladders, legends, hours, climbers] = await Promise.all([
      loadLadders(),
      loadLegends(),
      loadHours(),
      loadClimbers(),
    ])

    // the season itself comes with the ladders, and there is no page without it
    if (!ladders) {
      throw new Error('load the stats page: no ladders')
    }

    // the two answers are kept for different times, so around a reset one can still be about the old season
    return { ladders, legends: legends?.season === ladders.season ? legends : null, hours, climbers }
  }
}

export const loadStats = createStatsLoader()

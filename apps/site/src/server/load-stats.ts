import type { BusiestHoursContract, DayClimbersContract, LegendPicksContract } from '@brawltome/contracts'
import { busiestHoursSchema, dayClimbersSchema, ladderModes, legendPicksSchema } from '@brawltome/contracts'
import type { Ladders } from '../components/stats/stats-regions'
import { readApi } from './api'
import { cachedRead } from './cached-read'
import { createLaddersLoader, statsCacheTimes } from './ladders'
import { optionalRead } from './optional-read'

export type StatsPageData = {
  ladders: Ladders
  // each of these is one section, which stays away when its read failed
  legends: LegendPicksContract
  hours: BusiestHoursContract
  climbers: DayClimbersContract | null
}

export function createStatsLoader(): () => Promise<StatsPageData> {
  const loadLadders = createLaddersLoader({ modes: ladderModes })

  const loadLegends = cachedRead(
    () => readApi('/legends/picks', legendPicksSchema, 'load the legend picks', optionalRead),
    statsCacheTimes,
  )

  const loadHours = cachedRead(
    () => readApi('/busiest-hours', busiestHoursSchema, 'load the busiest hours', optionalRead),
    statsCacheTimes,
  )

  const loadClimbers = cachedRead(
    () => readApi('/climbers', dayClimbersSchema, 'load the climbers', optionalRead),
    statsCacheTimes,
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

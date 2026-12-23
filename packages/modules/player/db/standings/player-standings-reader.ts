import type { Database } from '@brawltome/foundation'
import { seasonAt } from '../../domain/season-starts'
import { createSeasonStartsReader } from '../ladder/read-season-starts'
import type { PlayerStandings } from './read-player-standings'
import { readPlayerStandings } from './read-player-standings'

export type PlayerStandingsReader = {
  // the season running now
  currentSeason(): Promise<number>
  // season is the one running now, which a standing can be older than
  standingsOf(brawlhallaIds: readonly number[]): Promise<{ season: number; players: PlayerStandings[] }>
}

export function createPlayerStandingsReader(database: Database): PlayerStandingsReader {
  const cachedSeasonStarts = createSeasonStartsReader(database)

  return {
    async currentSeason() {
      return seasonAt(await cachedSeasonStarts(), new Date())
    },

    async standingsOf(brawlhallaIds) {
      const seasons = await cachedSeasonStarts()
      const players = await readPlayerStandings(database, seasons, brawlhallaIds)

      return { season: seasonAt(seasons, new Date()), players }
    },
  }
}

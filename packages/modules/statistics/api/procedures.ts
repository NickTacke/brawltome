import { legendPicksSchema } from '@brawltome/contracts'
import { createReadCache, internalProcedure } from '@brawltome/foundation'
import type { PlayerRuntime } from '@brawltome/player'
import { createSeasonStartsReader } from '@brawltome/player'
import { createLegendBoardReader } from './legend-board-reader'
import { createLegendPlayersProcedure } from './legend-players'
import { createLegendPlayersFindProcedure } from './legend-players-find'
import { createPlayerLegendPlacesProcedure } from './player-legend-places'
import { readLegendPicks } from './read-legend-picks'

// season-picks adds a few hundred players an hour, which barely moves a share
const picksLifetimeMs = 60 * 60 * 1000

export function createStatisticsProcedures(runtime: PlayerRuntime) {
  const { database, logger } = runtime
  const legendBoards = createLegendBoardReader(runtime, createSeasonStartsReader(database))

  // checked before it is kept, so an answer the route can't give never replaces a good one
  const cachedLegendPicks = createReadCache(async () => {
    try {
      return legendPicksSchema.parse(await readLegendPicks(database))
    } catch (error) {
      // the cache answers with the last good one, so nobody would notice otherwise
      logger.error('statistics.legend_picks.read_failed', error)

      throw error
    }
  }, picksLifetimeMs)

  const legendPicks = internalProcedure
    .route({
      method: 'GET',
      path: '/legends/picks',
      operationId: 'statistics.legendPicks',
      summary:
        "Each legend's pick rate and win rate this season among players from diamond up, and how the same players' picks changed since last season",
      tags: ['statistics'],
    })
    .output(legendPicksSchema)
    .handler(() => cachedLegendPicks())

  return {
    legendPicks,
    legendPlayers: createLegendPlayersProcedure(runtime, legendBoards),
    legendPlayersFind: createLegendPlayersFindProcedure(database, legendBoards),
    playerLegendPlaces: createPlayerLegendPlacesProcedure(runtime, legendBoards),
  }
}

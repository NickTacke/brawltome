import {
  everyRegion,
  legendPlayersFindCount,
  legendPlayersFindInputSchema,
  legendPlayersFindSchema,
  parseRankedBoardFind,
} from '@brawltome/contracts'
import type { Database } from '@brawltome/foundation'
import { internalProcedure } from '@brawltome/foundation'
import { findPlayersNamed } from '@brawltome/player'
import { findOnBoard } from '../domain/legend-boards'
import { findLegend, legendNotFound } from './find-legend'
import type { LegendBoardReader } from './legend-board-reader'

export function createLegendPlayersFindProcedure(
  database: Database,
  { cachedBoards, describeStandings }: LegendBoardReader,
) {
  return internalProcedure
    .route({
      method: 'GET',
      path: '/legends/{legend}/players/find',
      operationId: 'statistics.legendPlayersFind',
      summary: "Find players on a legend's board by name, place or Elo",
      tags: ['statistics'],
    })
    .errors({ LEGEND_NOT_FOUND: legendNotFound })
    .input(legendPlayersFindInputSchema)
    .output(legendPlayersFindSchema)
    .handler(async ({ input: { legend: idOrName, region = everyRegion, text }, errors }) => {
      const legend = findLegend(idOrName)

      if (!legend) {
        throw errors.LEGEND_NOT_FOUND()
      }

      const { boards } = await cachedBoards()
      const board = boards.get(legend.id) ?? []
      const among = board.map(({ look }) => look.brawlhallaId)
      const namedIds = new Set(await findPlayersNamed(database.sql, { text, among }))

      const found = findOnBoard(board, {
        region,
        find: parseRankedBoardFind(text),
        namedIds,
        limit: legendPlayersFindCount,
      })

      return describeStandings(found)
    })
}

import { createKeyedOrInternalProcedure } from '@brawltome/api-keys'
import {
  everyRegion,
  legendPlayersAnswerSchema,
  legendPlayersInputSchema,
  legendPlayersPageSize,
} from '@brawltome/contracts'
import type { PlayerRuntime } from '@brawltome/player'
import { boardPage } from '../domain/legend-boards'
import { findLegend, legendNotFound } from './find-legend'
import { inputRules } from './input-rules'
import type { LegendBoardReader } from './legend-board-reader'

// what the docs describe and our own site calls too. it only reads what we store
export function createLegendPlayersProcedure(
  runtime: PlayerRuntime,
  { cachedBoards, describeStandings }: LegendBoardReader,
) {
  return createKeyedOrInternalProcedure(runtime, inputRules)
    .route({
      method: 'GET',
      path: '/legends/{legend}/players',
      operationId: 'statistics.legendPlayers',
      summary: "Get a legend's best players",
      description: 'The players with the highest Elo on a legend this season, 50 at a time.',
      tags: ['legends'],
    })
    .errors({ LEGEND_NOT_FOUND: legendNotFound })
    .input(legendPlayersInputSchema)
    .output(legendPlayersAnswerSchema)
    .handler(async ({ input, errors }) => {
      const { region = everyRegion, page = 1 } = input
      const legend = findLegend(input.legend)

      if (!legend) {
        throw errors.LEGEND_NOT_FOUND()
      }

      const { season, seasonStartedAt, boards } = await cachedBoards()

      const { standings, ...counts } = boardPage(boards.get(legend.id) ?? [], {
        region,
        page,
        pageSize: legendPlayersPageSize,
      })

      return { season, seasonStartedAt, legend, region, page, ...counts, standings: await describeStandings(standings) }
    })
}

import { createKeyedOrInternalProcedure } from '@brawltome/api-keys'
import type { LegendPlayerContract } from '@brawltome/contracts'
import {
  everyRegion,
  legendPlayersAnswerSchema,
  legendPlayersInputSchema,
  legendPlayersPageSize,
} from '@brawltome/contracts'
import { createReadCache } from '@brawltome/foundation'
import type { createSeasonStartsReader, PlayerRuntime } from '@brawltome/player'
import { createPlayerStandingsReader, mapMainLegend } from '@brawltome/player'
import type { BoardPage } from '../domain/legend-boards'
import { boardPage } from '../domain/legend-boards'
import { describePlayers } from './describe-players'
import { findLegend } from './find-legend'
import { inputRules } from './input-rules'
import { readLegendBoards } from './read-legend-boards'

// season-picks stores new ratings this often
const boardsLifetimeMs = 5 * 60 * 1000

const legendNotFound = { status: 404, message: 'No legend has this name or id' }

// what the docs describe and our own site calls too. it only reads what we store
export function createLegendPlayersProcedure(
  runtime: PlayerRuntime,
  cachedSeasonStarts: ReturnType<typeof createSeasonStartsReader>,
) {
  const { database, logger } = runtime
  const standingsReader = createPlayerStandingsReader(database, cachedSeasonStarts)

  const cachedBoards = createReadCache(async () => {
    try {
      return await readLegendBoards(database, cachedSeasonStarts)
    } catch (error) {
      // the cache answers with the last good ones, so nobody would notice otherwise
      logger.error('statistics.legend_boards.read_failed', error)

      throw error
    }
  }, boardsLifetimeMs)

  async function describeStandings(standings: BoardPage['standings']): Promise<LegendPlayerContract[]> {
    const details = await describePlayers(
      runtime,
      standingsReader,
      standings.map(({ look }) => look),
    )

    return details.map(({ player, tier }, index) => {
      const { look, legendId: _, ...numbers } = standings[index]
      const { region, rating, observedAt } = look

      return { player, region, ...numbers, oneVsOne: { rating, tier }, seenAt: observedAt.toISOString() }
    })
  }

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
      const legend = mapMainLegend(findLegend(input.legend)?.heroId ?? null)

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

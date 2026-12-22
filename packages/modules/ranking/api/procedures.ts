import {
  busiestHoursSchema,
  dayClimbersSchema,
  leaderboardFindInputSchema,
  leaderboardFindOutputSchema,
  leaderboardOutputSchema,
  leaderboardPageInputSchema,
  leaderboardPageSize,
  leaderboardRecentActivityOutputSchema,
  leaderboardRecentMoversInputSchema,
  leaderboardRecentMoversOutputSchema,
  nullablePlayerRankedProfileSchema,
  playerBoardRanksInputSchema,
  playerBoardRanksSchema,
  playerReferenceByIdInputSchema,
  recentActivityPageSize,
} from '@brawltome/contracts'
import type { ModuleRuntime } from '@brawltome/foundation'
import { createReadCache, internalProcedure } from '@brawltome/foundation'
import { createPostgresPlayerReferences, readPlayerGuilds, readPlayerRankedProfile } from '@brawltome/player'
import { readBusiestHours } from '../db/busiest-hours'
import { readPlayerBoardRanks } from '../db/player-board-ranks'
import { createPostgresRanking } from '../db/postgres-ranking'
import { withOfficialValhallanTier } from '../domain/official-tier'
import { findNamedRows } from './find-named-rows'
import { readNamedDayClimbers } from './read-named-day-climbers'
import { readNamedLeaderboard } from './read-named-leaderboard'
import { readNamedRecentActivity, readNamedRecentMovers } from './read-named-recent-activity'

// the boards are scanned this often
const dayScansLifetimeMs = 15 * 60 * 1000

export function createRankingProcedures(runtime: ModuleRuntime) {
  const { queries } = createPostgresRanking(runtime.database)
  const references = createPostgresPlayerReferences(runtime.database)

  const readGuilds = (brawlhallaIds: readonly number[]) => readPlayerGuilds(runtime.database.sql, brawlhallaIds)

  const cachedDayClimbers = createReadCache(
    () => readNamedDayClimbers(runtime.database.sql, references),
    dayScansLifetimeMs,
  )

  const cachedBusiestHours = createReadCache(() => readBusiestHours(runtime.database.sql), dayScansLifetimeMs)

  const rankedById = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/ranked',
      operationId: 'ranking.rankedById',
      summary: 'Ranked profile of a player, with Valhallan tiers from the official boards',
      tags: ['ranking'],
    })
    .input(playerReferenceByIdInputSchema)
    .output(nullablePlayerRankedProfileSchema)
    .handler(async ({ input }) => {
      // the stored tier is still a correct answer, so a failed board read must not fail the profile
      const evidence = queries.playerValhallanEvidenceById(input.id).catch((error: unknown) => {
        runtime.logger.error('ranking.valhallan_evidence.read_failed', error, { brawlhallaId: input.id })

        return null
      })

      const [profile, officialEvidence] = await Promise.all([
        readPlayerRankedProfile(runtime.database, input.id),
        evidence,
      ])

      return withOfficialValhallanTier(profile, officialEvidence)
    })

  const boardRanksById = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{id}/board-ranks',
      operationId: 'ranking.boardRanksById',
      summary: "A player's place on the global 1v1 board and on the board of one region",
      tags: ['ranking'],
    })
    .input(playerBoardRanksInputSchema)
    .output(playerBoardRanksSchema)
    .handler(({ input }) =>
      readPlayerBoardRanks(runtime.database.sql, { brawlhallaId: input.id, region: input.region ?? null }),
    )

  const leaderboardPage = internalProcedure
    .route({
      method: 'GET',
      path: '/leaderboards/{mode}/{region}',
      operationId: 'ranking.leaderboardPage',
      summary: 'One page of a ranked leaderboard',
      tags: ['ranking'],
    })
    .input(leaderboardPageInputSchema)
    .output(leaderboardOutputSchema)
    .handler(({ input }) =>
      readNamedLeaderboard(queries, { references, readGuilds }, { ...input, pageSize: leaderboardPageSize }),
    )

  const leaderboardFind = internalProcedure
    .route({
      method: 'GET',
      path: '/leaderboards/{mode}/{region}/find',
      operationId: 'ranking.leaderboardFind',
      summary: 'The rows of a ranked leaderboard with a name, a place or a rating',
      tags: ['ranking'],
    })
    .input(leaderboardFindInputSchema)
    .output(leaderboardFindOutputSchema)
    .handler(({ input }) => findNamedRows(runtime.database.sql, references, input))

  const recentActivityPage = internalProcedure
    .route({
      method: 'GET',
      path: '/leaderboards/{mode}/{region}/recent-activity',
      operationId: 'ranking.recentActivityPage',
      summary: 'One page of who played on a board in the last hour',
      tags: ['ranking'],
    })
    .input(leaderboardPageInputSchema)
    .output(leaderboardRecentActivityOutputSchema)
    .handler(({ input }) =>
      readNamedRecentActivity(queries, references, { ...input, pageSize: recentActivityPageSize }),
    )

  const recentActivityMovers = internalProcedure
    .route({
      method: 'GET',
      path: '/leaderboards/{mode}/{region}/recent-movers',
      operationId: 'ranking.recentActivityMovers',
      summary: 'Biggest climbers, drops and most games on a board in the last hour',
      tags: ['ranking'],
    })
    .input(leaderboardRecentMoversInputSchema)
    .output(leaderboardRecentMoversOutputSchema)
    .handler(({ input }) => readNamedRecentMovers(queries, references, input))

  const dayClimbers = internalProcedure
    .route({
      method: 'GET',
      path: '/climbers',
      operationId: 'ranking.dayClimbers',
      summary: "Who gained the most 1v1 rating over the last day on each region's board",
      tags: ['ranking'],
    })
    .output(dayClimbersSchema)
    .handler(() => cachedDayClimbers())

  const busiestHours = internalProcedure
    .route({
      method: 'GET',
      path: '/busiest-hours',
      operationId: 'ranking.busiestHours',
      summary: "1v1 games the players on each region's board play per hour of the day, averaged over the last week",
      tags: ['ranking'],
    })
    .output(busiestHoursSchema)
    .handler(() => cachedBusiestHours())

  return {
    rankedById,
    boardRanksById,
    leaderboardPage,
    leaderboardFind,
    recentActivityPage,
    recentActivityMovers,
    dayClimbers,
    busiestHours,
  }
}

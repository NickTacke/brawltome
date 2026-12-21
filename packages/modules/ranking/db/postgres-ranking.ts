import type { Database } from '@brawltome/foundation'
import type { RankingPublicationStore } from '../domain/leaderboard-publication'
import type { PlayerValhallanQueries, RankingQueries, RecentMoversQueries } from '../domain/leaderboard-views'
import type { RankingRetentionStore } from '../retention'
import type { BoardReadOptions } from './board-request'
import { validateMode } from './board-request'
import { recordCollectionFailure } from './collection-failures'
import { expireGenerations } from './expire-generations'
import { readLeaderboardPage } from './leaderboard-page'
import { publishRegionGeneration, publishWindowGeneration } from './publish-generation'
import { readRecentActivity } from './recent-activity'
import { readRecentMovers } from './recent-movers'
import { readLatestRegionalBoards } from './regional-boards'
import { readPlayerValhallanEvidence } from './valhallan-evidence'

export type PostgresRanking = RankingPublicationStore &
  RankingRetentionStore & { queries: RankingQueries & PlayerValhallanQueries & RecentMoversQueries }

export function createPostgresRanking(database: Database, options: BoardReadOptions = {}): PostgresRanking {
  const client = database.sql

  return {
    queries: {
      getLeaderboard: (input) => readLeaderboardPage(client, input, options),
      getRecentActivity: (input) => readRecentActivity(client, input, options),
      getRecentMovers: (input) => readRecentMovers(client, input),
      playerValhallanEvidenceById: (brawlhallaId) => readPlayerValhallanEvidence(client, brawlhallaId),
    },

    readLatestRegionalBoards(mode) {
      validateMode(mode)

      return readLatestRegionalBoards(client, mode)
    },

    publishRegion: async (authorization, candidate) =>
      client.begin((transaction) => publishRegionGeneration(transaction, authorization, candidate)),

    publishGeneration: async (authorization, candidate) =>
      client.begin((transaction) => publishWindowGeneration(transaction, authorization, candidate)),

    expireGenerations: (authorization, input) => expireGenerations(client, authorization, input),

    recordCollectionFailure: (authorization, failure) => recordCollectionFailure(client, authorization, failure),
  }
}

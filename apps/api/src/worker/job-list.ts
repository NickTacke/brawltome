import type { PrimaryPlayerVerificationJobDependencies } from '@brawltome/accounts'
import { createPrimaryPlayerVerificationJob, proofEffectState } from '@brawltome/accounts'
import type { BhApiClient, BhApiClientOptions } from '@brawltome/bhapi'
import type { ClanRefreshJobDependencies, ClanSource, ClanWeeklySnapshotJobDependencies } from '@brawltome/clan'
import { createClanRefreshJob, createClanWeeklySnapshotJob } from '@brawltome/clan'
import type { ClanProjectionSource, PlayerProjectionSource, PostgresDiscovery } from '@brawltome/discovery'
import {
  createClanDiscoveryProjectionJob,
  createDiscoveryReconciliationJob,
  createPlayerDiscoveryProjectionJob,
} from '@brawltome/discovery'
import {
  createBrawltoolsClient,
  createEsportsRefreshJob,
  createEsportsSetsBackfillJob,
  enqueueEsportsSetsBackfill,
} from '@brawltome/esports'
import type { Database } from '@brawltome/foundation'
import type {
  CareerLegendResolver,
  PlayerNameVerificationJobDependencies,
  PostgresCareerPlayers,
  PostgresRankedPlayers,
  PrimaryMonitoringSnapshot,
} from '@brawltome/player'
import {
  createInteractivePlayerRefreshJob,
  createPlayerNameVerificationJob,
  createRankedPlayerPulseJob,
} from '@brawltome/player'
import type { JobDefinition, Lease, ProofEffectPayload } from '@brawltome/queue'
import { completeWithProofEffect, defineJob, leaderboardOperationKinds, proofContract } from '@brawltome/queue'
import type {
  LeaderboardCollectionJobDependencies,
  LeaderboardDeepCrawlJobDependencies,
  RankingRetentionStore,
} from '@brawltome/ranking'
import {
  createLeaderboardCollectionJob,
  createLeaderboardDeepCrawlJob,
  createRankingRetentionJob,
} from '@brawltome/ranking'
import type {
  StatisticsCollectionJobDependencies,
  StatisticsLegendMetaPublicationJobDependencies,
  StatisticsPublicationJobDependencies,
} from '@brawltome/statistics'
import {
  createStatisticsLegendMetaPublicationJob,
  createStatisticsLifetimeCollectionJob,
  createStatisticsPublicationJob,
  createStatisticsRankedCollectionJob,
} from '@brawltome/statistics'
import type { Telemetry } from '@brawltome/telemetry'
import { telemetryFetch } from '@brawltome/telemetry'

export type WorkerDiscoveryDependencies = {
  // projection and reconciliation work, on the discovery client
  work: Pick<PostgresDiscovery, 'deliverPendingPlayers' | 'deliverPendingClans' | 'reconcilePlayers' | 'reconcileClans'>
  // the quick checks claim makes, on the main client so they never queue behind a reconciliation
  checks: Pick<PostgresDiscovery, 'projectionEffectState' | 'reconciliationEffectApplied'>
  playerSource: PlayerProjectionSource
  clanSource: ClanProjectionSource
  leaseActive: (lease: Lease<unknown>) => Promise<boolean>
}

export type WorkerClanDependencies = {
  clans: ClanRefreshJobDependencies['clans']
  // the worker's Brawlhalla client, built around one section's source admission
  createBrawlhallaClient: (beforeRequest: BhApiClientOptions['beforeRequest']) => ClanSource
  weeklySnapshot: Pick<
    ClanWeeklySnapshotJobDependencies,
    | 'snapshots'
    | 'sliceGuilds'
    | 'guildDelayMs'
    | 'waitBetweenGuilds'
    | 'waitBeforeGuildRetry'
    | 'retryTimings'
    | 'now'
    | 'telemetry'
  >
}

export type WorkerAccountsDependencies = PrimaryPlayerVerificationJobDependencies & {
  primaryMonitoring: { readSnapshot(): Promise<PrimaryMonitoringSnapshot> }
}

type PlayerBrawlhallaClient = Pick<
  BhApiClient,
  'getPlayerRanked' | 'getPlayerStats' | 'getPlayerStatsV1Payload' | 'getPlayerTeamsV1Payload'
>

export type WorkerPlayerDependencies = {
  rankedPlayers: PostgresRankedPlayers
  careerPlayers: PostgresCareerPlayers
  // the worker's Brawlhalla client, built around one section's source admission
  createBrawlhallaClient: (beforeRequest: BhApiClientOptions['beforeRequest']) => PlayerBrawlhallaClient
  resolveLegendReference: CareerLegendResolver
  verifyName: PlayerNameVerificationJobDependencies['verifyName']
}

export type WorkerStatisticsDependencies = Omit<StatisticsCollectionJobDependencies, 'statistics'> & {
  statistics: StatisticsCollectionJobDependencies['statistics'] &
    StatisticsPublicationJobDependencies['statistics'] &
    StatisticsLegendMetaPublicationJobDependencies['statistics']
}

export type WorkerLeaderboardDependencies = LeaderboardCollectionJobDependencies & LeaderboardDeepCrawlJobDependencies

export type WorkerEsportsDependencies = {
  database: Database
}

export type WorkerJobDependencies = {
  ranking: RankingRetentionStore
  leaderboards: WorkerLeaderboardDependencies
  isRankingRetentionEnabled: boolean
  telemetry: Telemetry
  discovery: WorkerDiscoveryDependencies
  clan: WorkerClanDependencies
  accounts: WorkerAccountsDependencies
  player: WorkerPlayerDependencies
  statistics: WorkerStatisticsDependencies
  esports: WorkerEsportsDependencies
}

function createDiscoveryJobs(discovery: WorkerDiscoveryDependencies): Array<JobDefinition<unknown>> {
  const { work, checks, playerSource, clanSource, leaseActive } = discovery

  const playerProjection = createPlayerDiscoveryProjectionJob({
    deliverPending: (batchSize, effectOperationId, isLeaseActive) =>
      work.deliverPendingPlayers(playerSource, batchSize, effectOperationId, isLeaseActive),
    projectionEffectState: (effectOperationId) => checks.projectionEffectState('player', effectOperationId),
    leaseActive,
  })

  const clanProjection = createClanDiscoveryProjectionJob({
    deliverPending: (batchSize, effectOperationId, isLeaseActive) =>
      work.deliverPendingClans(clanSource, batchSize, effectOperationId, isLeaseActive),
    projectionEffectState: (effectOperationId) => checks.projectionEffectState('clan', effectOperationId),
    leaseActive,
  })

  const reconciliation = createDiscoveryReconciliationJob({
    reconcile: (owner, effectOperationId, isLeaseActive) =>
      owner === 'player'
        ? work.reconcilePlayers(playerSource, effectOperationId, isLeaseActive)
        : work.reconcileClans(clanSource, effectOperationId, isLeaseActive),
    reconciliationEffectApplied: (effectOperationId) => checks.reconciliationEffectApplied(effectOperationId),
    leaseActive,
  })

  return [playerProjection, clanProjection, reconciliation]
}

function createClanJobs(clan: WorkerClanDependencies): Array<JobDefinition<unknown>> {
  const { clans, createBrawlhallaClient, weeklySnapshot } = clan

  const createAdmittedSource: ClanRefreshJobDependencies['createAdmittedSource'] = (admitSource) =>
    createBrawlhallaClient(({ domain }) => admitSource(domain))

  const clanRefresh = createClanRefreshJob({ clans, createAdmittedSource })
  const clanWeeklySnapshot = createClanWeeklySnapshotJob({ ...weeklySnapshot, createAdmittedSource })

  return [clanRefresh, clanWeeklySnapshot]
}

function createPlayerJobs(
  player: WorkerPlayerDependencies,
  primaryMonitoring: WorkerAccountsDependencies['primaryMonitoring'],
): Array<JobDefinition<unknown>> {
  const { rankedPlayers, careerPlayers, createBrawlhallaClient, resolveLegendReference, verifyName } = player

  const interactiveRefresh = createInteractivePlayerRefreshJob({
    rankedPlayers,
    careerPlayers,
    resolveLegendReference,
    isPrimaryMonitoringTarget: async (assignmentId, brawlhallaId) => {
      const snapshot = await primaryMonitoring.readSnapshot()

      return snapshot.targets.some(
        (target) => target.assignmentId === assignmentId && target.brawlhallaId === brawlhallaId,
      )
    },
    createAdmittedSource: (admitSource) => {
      const client = createBrawlhallaClient(({ domain }) => admitSource(domain))

      return {
        getRanked: (brawlhallaId, options) => client.getPlayerRanked(brawlhallaId, options),
        getStats: (brawlhallaId, options) => client.getPlayerStats(brawlhallaId, options),
      }
    },
  })

  const rankedPulse = createRankedPlayerPulseJob({
    rankedPlayers,
    createAdmittedPulseSource: (admitSource) => {
      const client = createBrawlhallaClient(({ domain }) => admitSource(domain))

      return {
        getOneVsOne: (brawlhallaId, options) => client.getPlayerStatsV1Payload(brawlhallaId, 'ranked_1v1', options),
        getFixedTeams: (brawlhallaId, options) => client.getPlayerTeamsV1Payload(brawlhallaId, options),
      }
    },
  })

  const nameVerification = createPlayerNameVerificationJob({ verifyName })

  return [interactiveRefresh, rankedPulse, nameVerification]
}

function createLeaderboardJobs(leaderboards: WorkerLeaderboardDependencies): Array<JobDefinition<unknown>> {
  const collections = leaderboardOperationKinds.map((kind) => createLeaderboardCollectionJob(kind, leaderboards))

  return [...collections, createLeaderboardDeepCrawlJob(leaderboards)]
}

export function createStatisticsJobs(statistics: WorkerStatisticsDependencies): Array<JobDefinition<unknown>> {
  return [
    createStatisticsRankedCollectionJob(statistics),
    createStatisticsLifetimeCollectionJob(statistics),
    createStatisticsPublicationJob(statistics),
    createStatisticsLegendMetaPublicationJob(statistics),
  ]
}

function createEsportsJobs(esports: WorkerEsportsDependencies, telemetry: Telemetry): Array<JobDefinition<unknown>> {
  const { database } = esports

  // through telemetry, so source_calls_total counts every brawltools call
  const countedFetch = (input: string, init: RequestInit) => telemetryFetch(telemetry, 'brawltools', fetch, input, init)
  const createClient = (admit: () => Promise<void>) => createBrawltoolsClient({ admit, fetch: countedFetch })

  const enqueueBackfill = (brawlhallaId: number) => enqueueEsportsSetsBackfill(database, brawlhallaId)
  const { logger } = telemetry
  const refresh = createEsportsRefreshJob({ database, logger, createClient, enqueueBackfill })
  const backfill = createEsportsSetsBackfillJob({ database, logger, createClient })

  return [refresh, backfill]
}

// a proof row with a primary-player key is a verification written before the kind existed, or a replay of one
function createProofJob(
  primaryPlayerVerification: JobDefinition<ProofEffectPayload>,
): JobDefinition<ProofEffectPayload> {
  return defineJob<ProofEffectPayload>({
    ...proofContract,
    failureCode: 'proof_execution_failed',
    effectState: proofEffectState,
    run(lease, tools) {
      if (lease.operationKey.startsWith('primary-player:')) {
        return primaryPlayerVerification.run(lease, tools)
      }

      return completeWithProofEffect(lease, tools)
    },
  })
}

export function createWorkerJobs(dependencies: WorkerJobDependencies): Array<JobDefinition<unknown>> {
  const rankingRetention = createRankingRetentionJob({
    store: dependencies.ranking,
    isEnabled: dependencies.isRankingRetentionEnabled,
    telemetry: dependencies.telemetry,
  })

  const primaryPlayerVerification = createPrimaryPlayerVerificationJob(dependencies.accounts)

  return [
    rankingRetention,
    ...createLeaderboardJobs(dependencies.leaderboards),
    ...createDiscoveryJobs(dependencies.discovery),
    ...createClanJobs(dependencies.clan),
    ...createPlayerJobs(dependencies.player, dependencies.accounts.primaryMonitoring),
    ...createStatisticsJobs(dependencies.statistics),
    ...createEsportsJobs(dependencies.esports, dependencies.telemetry),
    primaryPlayerVerification,
    createProofJob(primaryPlayerVerification),
  ]
}

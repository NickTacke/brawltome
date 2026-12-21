import type { AccountsJobDependencies } from '@brawltome/accounts'
import { createAccountsJobs } from '@brawltome/accounts'
import type { BhApiClient, BhApiClientOptions } from '@brawltome/bhapi'
import type { ClanJobDependencies, ClanSource } from '@brawltome/clan'
import { createClanJobs } from '@brawltome/clan'
import type { DiscoveryJobDependencies } from '@brawltome/discovery'
import { createDiscoveryJobs } from '@brawltome/discovery'
import type { EsportsJobDependencies } from '@brawltome/esports'
import { createEsportsJobs } from '@brawltome/esports'
import type { PlayerJobDependencies, PrimaryMonitoringSnapshot } from '@brawltome/player'
import { createPlayerJobs } from '@brawltome/player'
import type { JobDefinition, SourceAdmitter } from '@brawltome/queue'
import type { RankingJobDependencies } from '@brawltome/ranking'
import { createRankingJobs } from '@brawltome/ranking'
import type { StatisticsJobDependencies } from '@brawltome/statistics'
import { createStatisticsJobs } from '@brawltome/statistics'

type BrawlhallaClientFactory<Client> = (beforeRequest: BhApiClientOptions['beforeRequest']) => Client

// every request the client makes first passes the running job's admission for its domain
function admitEachRequest<Client>(createClient: BrawlhallaClientFactory<Client>) {
  return (admitSource: SourceAdmitter) => createClient(({ domain }) => admitSource(domain))
}

export type WorkerClanDependencies = Omit<ClanJobDependencies, 'createAdmittedSource'> & {
  // the worker's Brawlhalla client, built around the running job's source admission
  createBrawlhallaClient: BrawlhallaClientFactory<ClanSource>
}

export type WorkerAccountsDependencies = AccountsJobDependencies & {
  primaryMonitoring: { readSnapshot(): Promise<PrimaryMonitoringSnapshot> }
}

type PlayerBrawlhallaClient = Pick<
  BhApiClient,
  'getPlayerRanked' | 'getPlayerStats' | 'getPlayerStatsV1Payload' | 'getPlayerTeamsV1Payload'
>

export type WorkerPlayerDependencies = Pick<
  PlayerJobDependencies,
  'rankedPlayers' | 'careerPlayers' | 'resolveLegendReference' | 'verifyName'
> & {
  // the worker's Brawlhalla client, built around the running job's source admission
  createBrawlhallaClient: BrawlhallaClientFactory<PlayerBrawlhallaClient>
}

export type WorkerJobDependencies = {
  ranking: RankingJobDependencies
  discovery: DiscoveryJobDependencies
  clan: WorkerClanDependencies
  accounts: WorkerAccountsDependencies
  player: WorkerPlayerDependencies
  statistics: StatisticsJobDependencies
  esports: EsportsJobDependencies
}

function createClanWorkerJobs(clan: WorkerClanDependencies): Array<JobDefinition<unknown>> {
  const { clans, createBrawlhallaClient, weeklySnapshot } = clan

  return createClanJobs({ clans, createAdmittedSource: admitEachRequest(createBrawlhallaClient), weeklySnapshot })
}

// the refresh and the pulse name the client's calls after what they read
function toRefreshSource(client: PlayerBrawlhallaClient): ReturnType<PlayerJobDependencies['createAdmittedSource']> {
  return {
    getRanked: (brawlhallaId, options) => client.getPlayerRanked(brawlhallaId, options),
    getStats: (brawlhallaId, options) => client.getPlayerStats(brawlhallaId, options),
  }
}

function toPulseSource(client: PlayerBrawlhallaClient): ReturnType<PlayerJobDependencies['createAdmittedPulseSource']> {
  return {
    getOneVsOne: (brawlhallaId, options) => client.getPlayerStatsV1Payload(brawlhallaId, 'ranked_1v1', options),
    getFixedTeams: (brawlhallaId, options) => client.getPlayerTeamsV1Payload(brawlhallaId, options),
  }
}

function createPlayerWorkerJobs(
  player: WorkerPlayerDependencies,
  primaryMonitoring: WorkerAccountsDependencies['primaryMonitoring'],
): Array<JobDefinition<unknown>> {
  const { rankedPlayers, careerPlayers, resolveLegendReference, verifyName, createBrawlhallaClient } = player
  const createAdmittedClient = admitEachRequest(createBrawlhallaClient)

  return createPlayerJobs({
    rankedPlayers,
    careerPlayers,
    resolveLegendReference,
    verifyName,
    isPrimaryMonitoringTarget: async (assignmentId, brawlhallaId) => {
      const snapshot = await primaryMonitoring.readSnapshot()

      return snapshot.targets.some(
        (target) => target.assignmentId === assignmentId && target.brawlhallaId === brawlhallaId,
      )
    },
    createAdmittedSource: (admitSource) => toRefreshSource(createAdmittedClient(admitSource)),
    createAdmittedPulseSource: (admitSource) => toPulseSource(createAdmittedClient(admitSource)),
  })
}

export function createWorkerJobs(dependencies: WorkerJobDependencies): Array<JobDefinition<unknown>> {
  const { accounts, createEvidenceResolver, primaryMonitoring } = dependencies.accounts

  return [
    ...createRankingJobs(dependencies.ranking),
    ...createDiscoveryJobs(dependencies.discovery),
    ...createClanWorkerJobs(dependencies.clan),
    ...createPlayerWorkerJobs(dependencies.player, primaryMonitoring),
    ...createStatisticsJobs(dependencies.statistics),
    ...createEsportsJobs(dependencies.esports),
    ...createAccountsJobs({ accounts, createEvidenceResolver }),
  ]
}

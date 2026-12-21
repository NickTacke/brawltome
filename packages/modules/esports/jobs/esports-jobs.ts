import type { Database } from '@brawltome/foundation'
import type { JobContract, JobDefinition } from '@brawltome/queue'
import type { Telemetry } from '@brawltome/telemetry'
import { telemetryFetch } from '@brawltome/telemetry'
import { createBrawltoolsClient } from '../source/brawltools-client'
import { enqueueEsportsSetsBackfill } from './enqueue-esports-jobs'
import { esportsRefreshContract } from './esports-refresh-contract'
import { createEsportsRefreshJob } from './esports-refresh-job'
import { esportsSetsBackfillContract } from './esports-sets-backfill-contract'
import { createEsportsSetsBackfillJob } from './esports-sets-backfill-job'

export type EsportsJobDependencies = {
  database: Database
  telemetry: Telemetry
}

export const esportsJobContracts: ReadonlyArray<JobContract<unknown>> = [
  esportsRefreshContract,
  esportsSetsBackfillContract,
]

export function createEsportsJobs(dependencies: EsportsJobDependencies): Array<JobDefinition<unknown>> {
  const { database, telemetry } = dependencies
  const { logger } = telemetry

  // through telemetry, so source_calls_total counts every brawltools call
  const countedFetch = (input: string, init: RequestInit) => telemetryFetch(telemetry, 'brawltools', fetch, input, init)
  const createClient = (admit: () => Promise<void>) => createBrawltoolsClient({ admit, fetch: countedFetch })
  const enqueueBackfill = (brawlhallaId: number) => enqueueEsportsSetsBackfill(database, brawlhallaId)

  const refreshJob = createEsportsRefreshJob({ database, logger, createClient, enqueueBackfill })
  const backfillJob = createEsportsSetsBackfillJob({ database, logger, createClient })

  return [refreshJob, backfillJob]
}

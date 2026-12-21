import type { BrawltomeModule } from '@brawltome/foundation'
import { createEsportsProcedures } from './api/procedures'
import { createEsports } from './migrations/0001-create-esports'

export { failureBackoffMs, linkedTtlMs, noneTtlMs } from './domain'
export { createEsportsJobs, type EsportsJobDependencies, esportsJobContracts } from './jobs/esports-jobs'
export { type EsportsRefreshPayload, esportsRefreshContract } from './jobs/esports-refresh-contract'
export { type EsportsSetsBackfillPayload, esportsSetsBackfillContract } from './jobs/esports-sets-backfill-contract'

const migrations = [createEsports] as const

export const esportsModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'esports' as const,
  dependsOn: ['queue', 'player'],
  migrations,
  routes: createEsportsProcedures,
} satisfies BrawltomeModule

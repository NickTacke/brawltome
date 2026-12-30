import type { BrawltomeModule } from '@brawltome/foundation'
import { createDailySalts } from './migrations/0001-create-daily-salts'

export { createPostgresDailySalts } from './db/postgres-daily-salts'
export { createDailyVisitorKeys } from './visits/daily-visitor-key'
export { networkOfAddress } from './visits/network-of-address'
export { recordSiteEvent } from './visits/record-site-event'
export { recordSiteVisit, type SiteVisitDependencies } from './visits/record-site-visit'
export { createServerBoundSalts } from './visits/server-bound-salt'
export { createVisitLimiter, type VisitLimiter } from './visits/visit-limiter'

const migrations = [createDailySalts] as const

export const analyticsModule = {
  name: 'analytics',
  dependsOn: [],
  migrations,
} satisfies BrawltomeModule

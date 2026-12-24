import type { BrawltomeModule } from '@brawltome/foundation'
import type { PlayerRuntime } from '@brawltome/player'
import { createStatisticsProcedures } from './api/procedures'
import { legendsSection } from './api/reference'
import { initializeStatisticsCohortTracer } from './migrations/0001-initialize-cohort-tracer'
import { addFullLaunchCohort } from './migrations/0002-full-launch-cohort'
import { addLegendMetaPublications } from './migrations/0003-add-legend-meta-publications'
import { addCareerWeaponUsage } from './migrations/0004-add-career-weapon-usage'
import { moveEffectTables } from './migrations/0005-move-effect-tables'
import { dropEffectTableCompatibility } from './migrations/0006-drop-effect-table-compatibility'
import { dropInsufficientCohortMembers } from './migrations/0007-drop-insufficient-cohort-members'
import { indexOperationKeys } from './migrations/0008-index-operation-keys'
import { addSeasonPicks } from './migrations/0009-add-season-picks'

export { seasonPicksContract } from './jobs/season-picks-contract'
export { type SeasonPicksSource, seasonPicksIntervalMs } from './jobs/season-picks-job'
export { type CreateSeasonPicksSchedule, reconcileSeasonPicksSchedule } from './jobs/season-picks-schedule'
export { createStatisticsJobs, type StatisticsJobDependencies, statisticsJobContracts } from './jobs/statistics-jobs'

const migrations = [
  initializeStatisticsCohortTracer,
  addFullLaunchCohort,
  addLegendMetaPublications,
  addCareerWeaponUsage,
  moveEffectTables,
  dropEffectTableCompatibility,
  dropInsufficientCohortMembers,
  indexOperationKeys,
  addSeasonPicks,
] as const

// the old collector's tables reference queue.operations
export const statisticsModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'statistics' as const,
  dependsOn: ['api-keys', 'queue', 'player'],
  migrations,
  routes: createStatisticsProcedures,
  publicApi: legendsSection,
} satisfies BrawltomeModule<PlayerRuntime>

import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { BrawltomeModule } from '@brawltome/foundation'
import { replayApiModule } from '../index'

// replay-api's own tables and the keys they point at, without replays, which only its procedures need
const replayApiTablesOnly = { ...replayApiModule, dependsOn: ['api-keys'] } satisfies BrawltomeModule

export const replayApiTestModules = [...apiKeysTestModules, replayApiTablesOnly] as const

// the database as it was before a migration ran, for a test that runs it on rows of its own
export function modulesBefore(identity: string): BrawltomeModule[] {
  const { migrations } = replayApiModule
  const index = migrations.findIndex((migration) => migration.identity === identity)

  return [...apiKeysTestModules, { ...replayApiTablesOnly, migrations: migrations.slice(0, index) }]
}

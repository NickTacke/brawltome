import type { BrawltomeModule } from '@brawltome/foundation'
import { replaysModule } from '../../index'
import { replaysTestModules } from '../testing'

// the database as it was before a migration of the client tables ran, for a test that runs it on rows of its own
export function modulesBefore(identity: string): BrawltomeModule[] {
  const { migrations } = replaysModule
  const index = migrations.findIndex((migration) => migration.identity === identity)
  const moduleBefore = { ...replaysModule, migrations: migrations.slice(0, index) }

  return replaysTestModules.map((module) => (module.name === replaysModule.name ? moduleBefore : module))
}

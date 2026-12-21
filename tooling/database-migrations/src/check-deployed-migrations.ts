import type { Migration } from '@brawltome/foundation'
import { deployedOrder } from '@brawltome/foundation/migrations'

// orderMigrations skips a deployed migration that is missing, so a fresh database would quietly migrate without it
export function checkDeployedMigrationsPresent(migrations: readonly Migration[]): void {
  const identities = new Set(migrations.map(({ identity }) => identity))

  for (const identity of deployedOrder) {
    if (!identities.has(identity)) {
      throw new Error(`deployed migration ${identity} is missing from the modules`)
    }
  }
}

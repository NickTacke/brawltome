import type { Migration } from '@brawltome/foundation'
import { deployedOrder } from '@brawltome/foundation/migrations'

// a module that drops a migration production already ran would leave the database ahead of the code
export function checkDeployedMigrationsPresent(migrations: readonly Migration[]): void {
  const identities = new Set(migrations.map(({ identity }) => identity))

  for (const identity of deployedOrder) {
    if (!identities.has(identity)) {
      throw new Error(`deployed migration ${identity} is missing from the modules`)
    }
  }
}

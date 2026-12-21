import type { Migration } from '@brawltome/foundation'
import { orderMigrations } from '@brawltome/foundation/migrations'
import { migrationModules } from './modules'

// every module's migrations in the order a fresh database applies them
export const orderedMigrations: readonly Migration[] = orderMigrations(
  migrationModules.flatMap((module) => module.migrations),
)

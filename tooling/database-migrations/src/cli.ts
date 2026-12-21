import { checkModuleList } from '@brawltome/foundation'
import { migratePostgres } from '@brawltome/foundation/migrations'
import { checkDeployedMigrationsPresent } from './check-deployed-migrations'
import { orderedMigrations } from './inventories'
import { migrationModules } from './modules'

const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL is required')
}

checkModuleList(migrationModules)
checkDeployedMigrationsPresent(orderedMigrations)
const applied = await migratePostgres(connectionString, orderedMigrations)

console.log(applied === 0 ? 'Migrations are up to date.' : `Applied ${applied} migration(s).`)

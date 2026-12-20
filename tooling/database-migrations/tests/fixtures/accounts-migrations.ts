import { accountsModule } from '@brawltome/accounts'

const { migrations } = accountsModule
const firstNeedingAnotherModule = migrations.findIndex((migration) => 'requires' in migration)

// these tests load only accounts, so they stop before the first migration that needs another module's
export const standaloneAccountsMigrations =
  firstNeedingAnotherModule === -1 ? migrations : migrations.slice(0, firstNeedingAnotherModule)

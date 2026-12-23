import type { BrawltomeModule, Database } from '@brawltome/foundation'
import { createAccountProcedures } from './api/procedures'
import { createPostgresAccountsStore } from './db/postgres-accounts-store'
import { commitProofEffect } from './db/proof-effects'
import { createAccounts } from './domain/accounts'
import type { ProofEffects } from './jobs/primary-player-verification-job'
import { initializeAndImportV2Accounts } from './migrations/0001-initialize-and-import-v2'
import { addV2AuthCutoverState } from './migrations/0002-add-v2-auth-cutover-state'
import { addAccountPreferences } from './migrations/0003-add-preferences'
import { addPrimaryPlayerVerification } from './migrations/0004-add-primary-player-verification'
import { addSavedPlayers } from './migrations/0005-add-saved-players'
import { addPinnedPlayerShortcuts } from './migrations/0006-add-pinned-player-shortcuts'
import { addV2AccountsImportEvidence } from './migrations/0007-add-v2-accounts-import-evidence'
import { consolidatePinnedPlayers } from './migrations/0008-consolidate-pinned-players'
import { addAccountTheme } from './migrations/0009-add-account-theme'
import { dropV2AuthState } from './migrations/0010-drop-v2-auth-state'
import { moveProofEffects } from './migrations/0011-move-proof-effects'
import { dropProofEffectsView } from './migrations/0012-drop-proof-effects-view'
import { dropAccountPreferences } from './migrations/0013-drop-preferences'
import { addThemes } from './migrations/0014-add-themes'

export { requireAccount } from './api/require-account'
export {
  type Account,
  type AccountAuthentication,
  type AccountSignIn,
  type Accounts,
  type DiscordSignInProfile,
  InvalidPinnedPlayerError,
  MAX_PINNED_PLAYERS,
  type PinnedPlayer,
  type PrimaryMonitoringSnapshot,
  type PrimaryMonitoringTarget,
  type PrimaryPlayer,
  type PrimaryPlayerEvidence,
  type PrimaryPlayerReference,
  type PrimaryPlayerVerificationAttempt,
  type PrimaryPlayerVerificationState,
  type PrimaryPlayerVerificationStatus,
} from './domain/accounts'
export { type AccountsJobDependencies, accountsJobContracts, createAccountsJobs } from './jobs/accounts-jobs'
export { primaryPlayerVerificationContract } from './jobs/primary-player-verification-contract'

export function createPostgresAccounts(database: Database) {
  const { store, readDemandedPlayerIds } = createPostgresAccountsStore(database)

  return {
    accounts: createAccounts({ store }),
    primaryMonitoring: { readSnapshot: () => store.readPrimaryMonitoringSnapshot() },
    demand: { readPlayerIds: readDemandedPlayerIds },
    proofEffects: { commit: (lease) => commitProofEffect(database, lease) } satisfies ProofEffects,
  }
}

const migrations = [
  initializeAndImportV2Accounts,
  addV2AuthCutoverState,
  addAccountPreferences,
  addPrimaryPlayerVerification,
  addSavedPlayers,
  addPinnedPlayerShortcuts,
  addV2AccountsImportEvidence,
  consolidatePinnedPlayers,
  addAccountTheme,
  dropV2AuthState,
  moveProofEffects,
  dropProofEffectsView,
  dropAccountPreferences,
  addThemes,
] as const

export const accountsModule = {
  // a literal, so the API router can serve the procedures under this name with their types
  name: 'accounts' as const,
  dependsOn: ['queue'],
  migrations,
  routes: createAccountProcedures,
} satisfies BrawltomeModule

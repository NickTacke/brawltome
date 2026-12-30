import type { Database } from '@brawltome/foundation'
import type { AccountsStore } from '../domain/accounts'
import { readDemandedPlayerIds } from './demanded-players'
import { upsertDiscordIdentity } from './discord-identity'
import { findAccount } from './find-account'
import { pinPlayer, readPinnedPlayers, reorderPinnedPlayers, unpinPlayer } from './pinned-players'
import { readPrimaryMonitoringSnapshot } from './primary-monitoring'
import {
  beginPrimaryPlayerVerification,
  completePrimaryPlayerVerification,
  findPrimaryPlayerVerificationAttempt,
  getPrimaryPlayerVerificationState,
} from './primary-player-verification'
import { createSession, deleteSession, extendSession, findSessionAccount } from './sessions'

export function createPostgresAccountsStore(database: Database): {
  store: AccountsStore
  readDemandedPlayerIds: () => Promise<number[]>
} {
  const client = database.sql

  return {
    store: {
      upsertDiscordIdentity: (profile) => upsertDiscordIdentity(client, profile),
      createSession: (session) => createSession(client, session),
      findSessionAccount: (id) => findSessionAccount(client, id),
      extendSession: (id, expiresAt) => extendSession(client, id, expiresAt),
      deleteSession: (id) => deleteSession(client, id),
      findAccount: (id) => findAccount(client, id),
      beginPrimaryPlayerVerification: (input) => beginPrimaryPlayerVerification(client, input),
      findPrimaryPlayerVerificationAttempt: (attemptId) => findPrimaryPlayerVerificationAttempt(client, attemptId),
      completePrimaryPlayerVerification: (input) => completePrimaryPlayerVerification(client, input),
      getPrimaryPlayerVerificationState: (accountId) => getPrimaryPlayerVerificationState(client, accountId),
      readPrimaryMonitoringSnapshot: () => readPrimaryMonitoringSnapshot(client),
      getPinnedPlayers: (accountId) => readPinnedPlayers(client, accountId),
      pinPlayer: (accountId, brawlhallaId) => pinPlayer(client, accountId, brawlhallaId),
      unpinPlayer: (accountId, brawlhallaId) => unpinPlayer(client, accountId, brawlhallaId),
      reorderPinnedPlayers: (accountId, orderedBrawlhallaIds) =>
        reorderPinnedPlayers(client, accountId, orderedBrawlhallaIds),
    },
    readDemandedPlayerIds: () => readDemandedPlayerIds(client),
  }
}

import { createHash, randomBytes, randomUUID } from 'node:crypto'

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const SESSION_EXTEND_THRESHOLD_MS = 7 * 24 * 60 * 60 * 1000

export const MAX_PINNED_PLAYERS = 20

export interface Account {
  id: string
  displayName: string
  avatarUrl: string | null
  createdAt: Date
}

export class InvalidPinnedPlayerError extends Error {
  constructor(message = 'Invalid Pinned Player') {
    super(message)
    this.name = 'InvalidPinnedPlayerError'
  }
}

export interface DiscordSignInProfile {
  providerAccountId: string
  displayName: string
  avatarHash: string | null
}

export type AccountAuthentication =
  | { status: 'anonymous' }
  | {
      status: 'signedIn'
      account: Account
      expiresAt: Date
    }

export interface AccountSignIn {
  account: Account
  sessionToken: string
  expiresAt: Date
}

export interface PrimaryPlayerReference {
  brawlhallaId: number
  name: string | null
}

export interface PrimaryPlayer extends PrimaryPlayerReference {
  verifiedAt: Date
}

export interface PrimaryMonitoringTarget {
  assignmentId: string
  brawlhallaId: number
  verifiedAt: Date
}

export interface PrimaryMonitoringSnapshot {
  observedAt: Date
  targets: PrimaryMonitoringTarget[]
}

export type PrimaryPlayerVerificationStatus = 'pending' | 'failed' | 'conflict' | 'verified'

export interface PrimaryPlayerVerificationAttempt {
  id: string
  status: PrimaryPlayerVerificationStatus
  startedAt: Date
  completedAt: Date | null
  player: PrimaryPlayerReference | null
}

export interface PrimaryPlayerVerificationState {
  primaryPlayer: PrimaryPlayer | null
  attempts: PrimaryPlayerVerificationAttempt[]
}

export interface PrimaryPlayerEvidence extends PrimaryPlayerReference {
  checkedAt: Date
  source: 'brawlhalla-v0-steam-search'
}

export interface PinnedPlayer {
  brawlhallaId: number
  order: number
  pinnedAt: Date
}

export interface Accounts {
  signInWithDiscord(profile: DiscordSignInProfile): Promise<AccountSignIn>
  authenticate(sessionToken: string | null): Promise<AccountAuthentication>
  signOut(sessionToken: string): Promise<void>
  findAccount(accountId: string): Promise<Account | null>
  beginPrimaryPlayerVerification(input: {
    accountId: string
    steamId: string
    idempotencyKey: string
  }): Promise<PrimaryPlayerVerificationAttempt>
  resolvePrimaryPlayerVerification(
    attemptId: string,
    resolver: { resolve(steamId: string): Promise<PrimaryPlayerEvidence | null> },
  ): Promise<PrimaryPlayerVerificationAttempt>
  getPrimaryPlayerVerificationState(accountId: string): Promise<PrimaryPlayerVerificationState>
  getPinnedPlayers(accountId: string): Promise<PinnedPlayer[]>
  pinPlayer(accountId: string, brawlhallaId: number): Promise<PinnedPlayer>
  unpinPlayer(accountId: string, brawlhallaId: number): Promise<void>
  reorderPinnedPlayers(accountId: string, orderedBrawlhallaIds: readonly number[]): Promise<PinnedPlayer[]>
}

export interface AccountsStore {
  upsertDiscordIdentity(profile: DiscordSignInProfile): Promise<Account>
  createSession(session: { id: string; accountId: string; expiresAt: Date }): Promise<void>
  findSessionAccount(id: string): Promise<{ account: Account; expiresAt: Date } | null>
  extendSession(id: string, expiresAt: Date): Promise<void>
  deleteSession(id: string): Promise<void>
  findAccount(id: string): Promise<Account | null>
  beginPrimaryPlayerVerification(input: {
    attemptId: string
    accountId: string
    steamId: string
    idempotencyKey: string
    startedAt: Date
  }): Promise<PrimaryPlayerVerificationAttempt>
  findPrimaryPlayerVerificationAttempt(
    attemptId: string,
  ): Promise<{ attempt: PrimaryPlayerVerificationAttempt; steamId: string } | null>
  completePrimaryPlayerVerification(input: {
    attemptId: string
    evidence: PrimaryPlayerEvidence | null
    completedAt: Date
  }): Promise<PrimaryPlayerVerificationAttempt>
  getPrimaryPlayerVerificationState(accountId: string): Promise<PrimaryPlayerVerificationState>
  readPrimaryMonitoringSnapshot(): Promise<PrimaryMonitoringSnapshot>
  getPinnedPlayers(accountId: string): Promise<PinnedPlayer[]>
  pinPlayer(accountId: string, brawlhallaId: number): Promise<PinnedPlayer>
  unpinPlayer(accountId: string, brawlhallaId: number): Promise<void>
  reorderPinnedPlayers(accountId: string, orderedBrawlhallaIds: readonly number[]): Promise<PinnedPlayer[]>
}

interface CreateAccountsOptions {
  store: AccountsStore
  now?: () => Date
  generateToken?: () => string
  generateId?: () => string
}

export function createAccounts({
  store,
  now = () => new Date(),
  generateToken = () => randomBytes(32).toString('base64url'),
  generateId = randomUUID,
}: CreateAccountsOptions): Accounts {
  return {
    async signInWithDiscord(profile) {
      const account = await store.upsertDiscordIdentity(profile)
      const sessionToken = generateToken()
      const expiresAt = new Date(now().getTime() + SESSION_TTL_MS)

      await store.createSession({ id: hashSessionToken(sessionToken), accountId: account.id, expiresAt })

      return { account, sessionToken, expiresAt }
    },

    async authenticate(sessionToken) {
      if (!sessionToken) {
        return { status: 'anonymous' }
      }

      const sessionId = hashSessionToken(sessionToken)
      const current = await store.findSessionAccount(sessionId)
      const checkedAt = now()

      if (!current || current.expiresAt.getTime() <= checkedAt.getTime()) {
        return { status: 'anonymous' }
      }

      if (current.expiresAt.getTime() - checkedAt.getTime() >= SESSION_EXTEND_THRESHOLD_MS) {
        return { status: 'signedIn', account: current.account, expiresAt: current.expiresAt }
      }

      const expiresAt = new Date(checkedAt.getTime() + SESSION_TTL_MS)

      await store.extendSession(sessionId, expiresAt)

      return { status: 'signedIn', account: current.account, expiresAt }
    },

    async signOut(sessionToken) {
      await store.deleteSession(hashSessionToken(sessionToken))
    },

    findAccount(accountId) {
      return store.findAccount(accountId)
    },

    async beginPrimaryPlayerVerification(input) {
      return store.beginPrimaryPlayerVerification({
        ...input,
        attemptId: generateId(),
        startedAt: now(),
      })
    },

    async resolvePrimaryPlayerVerification(attemptId, resolver) {
      const pending = await store.findPrimaryPlayerVerificationAttempt(attemptId)

      if (!pending) {
        throw new Error('Unknown Primary Player verification attempt')
      }

      if (pending.attempt.status !== 'pending') {
        return pending.attempt
      }

      const evidence = await resolver.resolve(pending.steamId)

      return store.completePrimaryPlayerVerification({ attemptId, evidence, completedAt: now() })
    },

    getPrimaryPlayerVerificationState(accountId) {
      return store.getPrimaryPlayerVerificationState(accountId)
    },

    getPinnedPlayers(accountId) {
      return store.getPinnedPlayers(accountId)
    },

    pinPlayer(accountId, brawlhallaId) {
      requireBrawlhallaId(brawlhallaId)

      return store.pinPlayer(accountId, brawlhallaId)
    },

    unpinPlayer(accountId, brawlhallaId) {
      requireBrawlhallaId(brawlhallaId)

      return store.unpinPlayer(accountId, brawlhallaId)
    },

    reorderPinnedPlayers(accountId, orderedBrawlhallaIds) {
      if (new Set(orderedBrawlhallaIds).size !== orderedBrawlhallaIds.length) {
        throw new InvalidPinnedPlayerError('Pinned Player order contains duplicate players')
      }

      for (const brawlhallaId of orderedBrawlhallaIds) {
        requireBrawlhallaId(brawlhallaId)
      }

      return store.reorderPinnedPlayers(accountId, orderedBrawlhallaIds)
    },
  }
}

function requireBrawlhallaId(value: number): void {
  if (!Number.isInteger(value) || value < 1 || value > 2_147_483_647) {
    throw new InvalidPinnedPlayerError('Invalid Brawlhalla player ID')
  }
}

function hashSessionToken(sessionToken: string): string {
  return createHash('sha256').update(sessionToken).digest('hex')
}

import { createPostgresAccounts } from '@brawltome/accounts'
import type { Database } from '@brawltome/foundation'
import { cleanDeviceName } from '../domain/device-names'
import type { LinkPoll, StartedLink } from '../domain/links'
import type { Secret } from '../domain/secrets'
import { parseSecret } from '../domain/secrets'
import type { TokenAuthentication } from '../domain/tokens'
import { claimLink, findPolledLink, startLink } from './links'
import type { LiveToken } from './tokens'
import { findLiveToken, signOutToken } from './tokens'

// what the app's own routes call
export interface DesktopSignIn {
  startLink(input: { deviceName: string }): Promise<StartedLink>
  pollLink(deviceSecret: string): Promise<LinkPoll>
  authenticate(token: string | null): Promise<TokenAuthentication>
  signOut(token: LiveToken): Promise<boolean>
}

export function createPostgresDesktopSignIn(database: Database): DesktopSignIn {
  const { accounts } = createPostgresAccounts(database)
  const { sql } = database

  async function pollLink(deviceSecret: string): Promise<LinkPoll> {
    const secret = parseSecret(deviceSecret)

    if (!secret) {
      return { status: 'expired' }
    }

    const link = await findPolledLink(sql, secret)

    if (!link || link.status === 'claimed') {
      return { status: 'expired' }
    }

    if (link.status !== 'approved') {
      return { status: link.status }
    }

    return handOutToken(secret, link.accountId)
  }

  async function handOutToken(deviceSecret: Secret, accountId: string): Promise<LinkPoll> {
    // before the token is made, since nothing may fail between making it and handing it out
    const account = await accounts.findAccount(accountId)

    if (!account) {
      return { status: 'expired' }
    }

    const token = await claimLink(sql, deviceSecret)

    return token ? { status: 'approved', token, account } : { status: 'expired' }
  }

  async function authenticate(rawToken: string | null): Promise<TokenAuthentication> {
    const token = parseSecret(rawToken)
    const liveToken = token ? await findLiveToken(sql, token) : null

    if (!liveToken) {
      return { status: 'signedOut' }
    }

    const account = await accounts.findAccount(liveToken.accountId)

    return account ? { status: 'signedIn', account, tokenId: liveToken.tokenId } : { status: 'signedOut' }
  }

  return {
    startLink: ({ deviceName }) => startLink(sql, cleanDeviceName(deviceName)),
    pollLink,
    authenticate,
    signOut: (token) => signOutToken(sql, token),
  }
}

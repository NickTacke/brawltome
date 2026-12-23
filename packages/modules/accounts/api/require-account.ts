import { ORPCError } from '@orpc/server'
import type { Account, Accounts } from '../domain/accounts'

// the site never names an account: every call carries the visitor's session token, and this checks it each time
export async function requireAccount(accounts: Accounts, sessionToken: string | undefined): Promise<Account> {
  const authentication = await accounts.authenticate(sessionToken ?? null)

  if (authentication.status === 'anonymous') {
    throw new ORPCError('UNAUTHORIZED')
  }

  return authentication.account
}

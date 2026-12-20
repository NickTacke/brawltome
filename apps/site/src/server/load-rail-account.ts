import '@tanstack/react-start/server-only'
import { MAX_PINNED_PLAYERS } from '@brawltome/contracts'
import type { RailAccount } from '../components/rail/rail-account'
import { signedOutRail, toRailAccount } from '../components/rail/rail-account'
import type { AccountSession } from './load-account'
import { readSignedInAccount } from './load-account'
import { logFailure } from './telemetry'

/** The visitor's avatar and pinned players for the rail. Without a session cookie it never asks the api. */
export async function loadRailAccount(session: AccountSession): Promise<RailAccount> {
  try {
    const signedIn = await readSignedInAccount(session)

    return signedIn ? toRailAccount(signedIn, MAX_PINNED_PLAYERS) : signedOutRail
  } catch (error) {
    logFailure('site.rail_account.load_failed', error)

    // thrown messages reach the browser, so the detail only goes to the server log
    throw new Error('load rail account: the account could not be read')
  }
}

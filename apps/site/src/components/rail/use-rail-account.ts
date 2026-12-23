import { useEffect, useSyncExternalStore } from 'react'
import { getRailAccount } from '../../server/account'
import { themeAccount } from '../theme/account-themes'
import type { RailAccount } from './rail-account'
import { signedOutRail } from './rail-account'
import { createRailAccountStore } from './rail-account-store'

// one account for the whole page, shared by the rail, the mobile menu, the account page and the pin button
export const railAccount = createRailAccountStore(async () => {
  const { account } = await themeAccount.followRead(() => getRailAccount())

  return account
})

const serverSnapshot = () => signedOutRail

export function useRailAccount(): RailAccount {
  // only after hydration, so the html is the same for every visitor and no page waits on the account
  useEffect(() => {
    void railAccount.loadOnce()
  }, [])

  return useSyncExternalStore(railAccount.subscribe, railAccount.current, serverSnapshot)
}

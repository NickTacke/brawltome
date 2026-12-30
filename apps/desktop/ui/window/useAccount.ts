import { useEffect, useState } from 'react'
import type { AccountActions } from './AccountRow'
import type { Account } from './account'
import { createClickGuard } from './account'
import { ask, follow } from './app-bridge'

const clickGuard = createClickGuard(() => performance.now())

// every answer comes back as a new account state
const accountActions: AccountActions = {
  onSignIn: () => clickGuard.allow(() => void ask('sign_in')),
  onCancelSignIn: () => clickGuard.allow(() => void ask('cancel_sign_in')),
  onSignOut: () => clickGuard.allow(() => void ask('sign_out')),
}

export function useAccount(): { account: Account | null; accountActions: AccountActions } {
  const [account, setAccount] = useState<Account | null>(null)

  useEffect(() => {
    const showAccount = (next: Account) => {
      clickGuard.noteState(next.state)
      setAccount(next)
    }

    return follow<Account>('app://account', 'get_account', showAccount)
  }, [])

  return { account, accountActions }
}

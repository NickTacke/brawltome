import { useEffect, useState } from 'react'
import type { AccountActions } from './AccountRow'
import type { Account } from './account'
import { ask, follow } from './app-bridge'

// every answer comes back as a new account state
const accountActions: AccountActions = {
  onSignIn: () => void ask('sign_in'),
  onCancelSignIn: () => void ask('cancel_sign_in'),
  onSignOut: () => void ask('sign_out'),
}

export function useAccount(): { account: Account | null; accountActions: AccountActions } {
  const [account, setAccount] = useState<Account | null>(null)

  useEffect(() => follow<Account>('app://account', 'get_account', setAccount), [])

  return { account, accountActions }
}

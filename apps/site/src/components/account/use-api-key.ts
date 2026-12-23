import type { AccountApiKeyContract } from '@brawltome/contracts'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { createAccountApiKey, deleteAccountApiKey } from '../../server/account'
import type { ApiKeyState, ApiKeyWriteAnswer } from './account-model'

type ShownKey = { apiKey: AccountApiKeyContract | null; newKey: string | null }

export function useApiKey(state: Extract<ApiKeyState, { status: 'loaded' }>) {
  const router = useRouter()
  // null until this page changes the key, from then on it knows better than what it loaded
  const [changed, setChanged] = useState<ShownKey | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const shown = changed ?? { apiKey: state.apiKey, newKey: null }

  async function write(send: () => Promise<ApiKeyWriteAnswer>) {
    setIsBusy(true)
    setHasFailed(false)

    const answer = await send().catch((): ApiKeyWriteAnswer => ({ kind: 'failed' }))

    setIsBusy(false)

    if (answer.kind === 'signedOut') {
      await router.invalidate()

      return
    }

    if (answer.kind === 'failed') {
      setHasFailed(true)

      return
    }

    setChanged(
      answer.kind === 'created' ? { apiKey: answer.apiKey, newKey: answer.key } : { apiKey: null, newKey: null },
    )
  }

  return {
    ...shown,
    isBusy,
    hasFailed,
    create: () => write(() => createAccountApiKey()),
    remove: () => write(() => deleteAccountApiKey()),
    hideNewKey: () => setChanged({ apiKey: shown.apiKey, newKey: null }),
  }
}

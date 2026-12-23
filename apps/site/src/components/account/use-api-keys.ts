import type { AccountApiContract } from '@brawltome/contracts'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { createAccountApiKey, deleteAccountApiKey } from '../../server/account'
import type { ApiKeyWriteAnswer } from './account-model'

type Shown = { api: AccountApiContract; secret: string | null }

// true when the api took it
export type ApiKeyWrite = Promise<boolean>

export function useApiKeys(loadedApi: AccountApiContract) {
  const router = useRouter()
  // null until this page changes a key, from then on it knows better than what it loaded
  const [changed, setChanged] = useState<Shown | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const shown = changed ?? { api: loadedApi, secret: null }

  async function write(send: () => Promise<ApiKeyWriteAnswer>): ApiKeyWrite {
    setIsBusy(true)
    setHasFailed(false)

    const answer = await send().catch((): ApiKeyWriteAnswer => ({ kind: 'failed' }))

    setIsBusy(false)

    if (answer.kind === 'signedOut') {
      await router.invalidate()

      return false
    }

    if (answer.kind === 'failed') {
      setHasFailed(true)

      return false
    }

    setChanged({ api: answer.api, secret: answer.kind === 'created' ? answer.secret : null })

    return true
  }

  return {
    ...shown,
    isBusy,
    hasFailed,
    create: (name: string) => write(() => createAccountApiKey({ data: name })),
    remove: (id: string) => write(() => deleteAccountApiKey({ data: id })),
    hideSecret: () => setChanged({ api: shown.api, secret: null }),
  }
}

import type { AccountApiContract } from '@brawltome/contracts'
import { useRouter } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { createAccountApiKey, deleteAccountApiKey } from '../../server/account'
import type { ApiKeyWriteAnswer } from './account-model'

type Shown = { api: AccountApiContract; secret: string | null }

// true when the api took it
export type ApiKeyWrite = Promise<boolean>

export function useApiKeys(loadedApi: AccountApiContract) {
  const router = useRouter()
  // null until this page changes a key, from then on it knows better than what it loaded
  const [changed, setChanged] = useState<Shown | null>(null)
  const [failed, setFailed] = useState<'create' | 'delete' | null>(null)
  const shown = changed ?? { api: loadedApi, secret: null }
  // a second press before the first answer sends nothing, also where the button can't be switched off in time
  const isSending = useRef(false)

  async function write(kind: 'create' | 'delete', send: () => Promise<ApiKeyWriteAnswer>): ApiKeyWrite {
    if (isSending.current) {
      return false
    }

    isSending.current = true
    setFailed(null)

    const answer = await send().catch((): ApiKeyWriteAnswer => ({ kind: 'failed' }))

    isSending.current = false

    if (answer.kind === 'signedOut') {
      await router.invalidate()

      return false
    }

    if (answer.kind === 'failed') {
      setFailed(kind)

      return false
    }

    // a key that is still open keeps its secret when another key goes
    setChanged({ api: answer.api, secret: answer.kind === 'created' ? answer.secret : shown.secret })

    return true
  }

  return {
    ...shown,
    // which of the two didn't go through, so the message can stand where it was pressed
    failed,
    forgetFailure: () => setFailed(null),
    // the whole key is gone from the page for good
    forgetSecret: () => setChanged({ api: shown.api, secret: null }),
    create: (name: string) => write('create', () => createAccountApiKey({ data: name })),
    remove: (id: string) => write('delete', () => deleteAccountApiKey({ data: id })),
  }
}

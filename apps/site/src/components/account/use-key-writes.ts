import type { AccountApiContract } from '@brawltome/contracts'
import { useRef, useState } from 'react'
import type { ApiKeyWriteAnswer } from './account-model'

type Shown = { api: AccountApiContract; secret: string | null }

export type FailedKeyWrite = { kind: 'create' } | { kind: 'delete'; id: string }

export type KeyWritePorts = {
  create: (name: string) => Promise<ApiKeyWriteAnswer>
  remove: (id: string) => Promise<ApiKeyWriteAnswer>
  // reads the page again, and is done once loadedApi is the new answer
  reload: () => Promise<void>
}

export function useKeyWrites(loadedApi: AccountApiContract, ports: KeyWritePorts) {
  // null until this page changes a key, from then on it knows better than what it loaded
  const [changed, setChanged] = useState<Shown | null>(null)
  const [failed, setFailed] = useState<FailedKeyWrite | null>(null)
  const shown = changed ?? { api: loadedApi, secret: null }
  // a second press before the first answer sends nothing, also where the button can't be switched off in time
  const isSending = useRef(false)

  // the api may have made the key and only its answer got lost, or another tab filled the list. a key that is still
  // open stays, a failed read would take it away for good
  async function readAgain() {
    if (shown.secret === null) {
      await ports.reload()
      setChanged(null)
    }
  }

  async function follow(answer: ApiKeyWriteAnswer, failure: FailedKeyWrite): Promise<boolean> {
    if (answer.kind === 'signedOut') {
      await ports.reload()

      return false
    }

    if (answer.kind === 'failed') {
      setFailed(failure)
      await readAgain()

      return false
    }

    // a key that is still open keeps its secret when another key goes
    setChanged((current) => ({
      api: answer.api,
      secret: answer.kind === 'created' ? answer.secret : (current?.secret ?? null),
    }))

    return true
  }

  // true when the api took it
  async function write(failure: FailedKeyWrite, send: () => Promise<ApiKeyWriteAnswer>): Promise<boolean> {
    if (isSending.current) {
      return false
    }

    isSending.current = true
    setFailed(null)

    try {
      const answer = await send().catch((): ApiKeyWriteAnswer => ({ kind: 'failed' }))

      return await follow(answer, failure)
    } finally {
      isSending.current = false
    }
  }

  return {
    ...shown,
    // which one didn't go through, so the message can stand where it was pressed
    failed,
    forgetFailure: () => setFailed(null),
    // the whole key is gone from the page for good
    forgetSecret: () => setChanged((current) => current && { ...current, secret: null }),
    create: (name: string) => write({ kind: 'create' }, () => ports.create(name)),
    remove: (id: string) => write({ kind: 'delete', id }, () => ports.remove(id)),
  }
}

export type KeyWrites = ReturnType<typeof useKeyWrites>

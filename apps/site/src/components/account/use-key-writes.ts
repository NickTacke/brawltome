import type { AccountApiContract } from '@brawltome/contracts'
import { useRef, useState } from 'react'
import type { ApiKeyWriteAnswer, ApiState } from './account-model'

// a key that was just made, while it can still be read
type MadeKey = { id: string; secret: string }
type Shown = { api: AccountApiContract; made: MadeKey | null }

export type FailedKeyWrite = { kind: 'create' } | { kind: 'delete'; id: string }

export type KeyWritePorts = {
  create: (name: string) => Promise<ApiKeyWriteAnswer>
  remove: (id: string) => Promise<ApiKeyWriteAnswer>
  // only the keys, so a part of the page that can't be read now stays as it is
  read: () => Promise<ApiState>
  leave: () => Promise<void>
}

// the api lists the newest key last
function newestKey(api: AccountApiContract, secret: string): MadeKey | null {
  const newest = api.keys.at(-1)

  return newest ? { id: newest.id, secret } : null
}

export function useKeyWrites(loadedApi: AccountApiContract, ports: KeyWritePorts) {
  // null until this page changes a key, from then on it knows better than what it loaded
  const [changed, setChanged] = useState<Shown | null>(null)
  const [failed, setFailed] = useState<FailedKeyWrite | null>(null)
  const shown = changed ?? { api: loadedApi, made: null }
  // a second press before the first answer sends nothing, also where the button can't be switched off in time
  const isSending = useRef(false)

  // a key that is still open stays open, whatever happens to the others
  function showKeys(api: AccountApiContract) {
    setChanged((current) => ({ api, made: current?.made ?? null }))
  }

  // the api may have made the key and only its answer got lost, or another tab filled the list
  async function readAgain() {
    const state = await ports.read().catch((): ApiState => ({ status: 'failed' }))

    if (state.status === 'loaded') {
      showKeys(state.api)
    }
  }

  async function follow(answer: ApiKeyWriteAnswer, failure: FailedKeyWrite): Promise<boolean> {
    if (answer.kind === 'signedOut') {
      await ports.leave()

      return false
    }

    if (answer.kind === 'failed') {
      await readAgain()
      setFailed(failure)

      return false
    }

    if (answer.kind === 'created') {
      setChanged({ api: answer.api, made: newestKey(answer.api, answer.secret) })
    } else {
      showKeys(answer.api)
    }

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
    forgetSecret: () => setChanged((current) => current && { ...current, made: null }),
    create: (name: string) => write({ kind: 'create' }, () => ports.create(name)),
    remove: (id: string) => write({ kind: 'delete', id }, () => ports.remove(id)),
  }
}

export type KeyWrites = ReturnType<typeof useKeyWrites>

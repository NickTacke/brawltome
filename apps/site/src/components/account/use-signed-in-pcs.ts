import type { SignedInPcContract } from '@brawltome/contracts'
import { useState } from 'react'
import type { PcSignOutAnswer } from './account-model'

export type SignedInPcsPorts = {
  signOut: (tokenId: string) => Promise<PcSignOutAnswer>
  leave: () => Promise<void>
}

export function useSignedInPcs(loadedPcs: SignedInPcContract[], { signOut, leave }: SignedInPcsPorts) {
  const [removedIds, setRemovedIds] = useState<ReadonlySet<string>>(new Set())
  const [failedId, setFailedId] = useState<string | null>(null)

  async function signOutPc(tokenId: string) {
    setFailedId(null)

    const answer = await signOut(tokenId).catch((): PcSignOutAnswer => ({ kind: 'failed' }))

    if (answer.kind === 'signedOut') {
      await leave()
    } else if (answer.kind === 'failed') {
      setFailedId(tokenId)
    } else {
      setRemovedIds((current) => new Set(current).add(tokenId))
    }
  }

  return { pcs: loadedPcs.filter(({ tokenId }) => !removedIds.has(tokenId)), failedId, signOutPc }
}

import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect, useState } from 'react'
import { isBeingRead } from './match-page-model'
import { repeatCheck } from './repeat-check'

// reading a file takes 10 to 20 seconds, longer when the replay worker is busy
const checkEveryMs = 5000

type ReadMatch = (matchId: string) => Promise<MatchDetailContract | null>

// the match as loaded, or as it is once its file is read again: one nobody opened for a while is read again when
// somebody does, and this asks until that is done
export function useFreshMatch(loaded: MatchDetailContract, readMatch: ReadMatch): MatchDetailContract {
  const [fresh, setFresh] = useState<MatchDetailContract | null>(null)
  const { id } = loaded
  // one read for another match says nothing about this one
  const match = isBeingRead(loaded) && fresh?.id === id ? fresh : loaded
  const isWaiting = isBeingRead(match)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    async function takeMatchOnceRead(signal: AbortSignal): Promise<boolean> {
      const next = await readMatch(id)

      if (signal.aborted || !next || isBeingRead(next)) {
        return false
      }

      setFresh(next)

      return true
    }

    return repeatCheck({
      everyMs: checkEveryMs,
      name: `check whether match ${id} is read again`,
      check: takeMatchOnceRead,
    })
  }, [id, isWaiting, readMatch])

  return match
}

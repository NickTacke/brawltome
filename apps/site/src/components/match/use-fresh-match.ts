import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect } from 'react'
import { isBeingRead } from './match-page-model'
import { repeatCheck } from './repeat-check'

// reading a file takes 10 to 20 seconds, longer when the replay worker is busy
const checkEveryMs = 5000

type ReadMatch = (matchId: string) => Promise<MatchDetailContract | null>

// a match nobody opened for a while has its file read again when somebody does. asks until that is done, and then has
// the page load the match anew
export function useFreshMatch(match: MatchDetailContract, readMatch: ReadMatch, reload: () => Promise<void>): void {
  const { id } = match
  const isWaiting = isBeingRead(match)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    // a reload that fails is tried again with the next check
    async function reloadOnceRead(signal: AbortSignal): Promise<boolean> {
      const next = await readMatch(id)

      if (signal.aborted || !next || isBeingRead(next)) {
        return false
      }

      await reload()

      return true
    }

    return repeatCheck({
      everyMs: checkEveryMs,
      name: `check whether match ${id} is read again`,
      check: reloadOnceRead,
    })
  }, [id, isWaiting, readMatch, reload])
}

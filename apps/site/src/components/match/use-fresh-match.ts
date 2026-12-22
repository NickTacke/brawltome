import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect } from 'react'
import { isBeingRead } from './match-page-model'

const checkEveryMs = 5000
// reading a file takes 10 to 20 seconds, longer when the replay worker is busy
const checks = 60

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

    let checksLeft = checks

    const timer = setInterval(() => {
      checksLeft--

      if (checksLeft === 0) {
        clearInterval(timer)
      }

      void check()
    }, checkEveryMs)

    // never rejects, a failed read just counts as a check
    async function check() {
      try {
        const next = await readMatch(id)

        if (next && !isBeingRead(next)) {
          clearInterval(timer)
          await reload()
        }
      } catch (error) {
        console.error(`check whether match ${id} is read again:`, error)
      }
    }

    return () => clearInterval(timer)
  }, [id, isWaiting, readMatch, reload])
}

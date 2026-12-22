import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect, useState } from 'react'
import { useStageTools } from './stage-tools'

type Art = MatchDetailContract['art']

// half of all matches are drawn within 79 s and nine in ten within 17 minutes, so the first five minutes are checked
// often and the rest of the wait a sixth as often, for as long as the page is open
const quickChecks = 30
const slowEvery = 6

// a queued export with an earlier manifest already has art to show
function isBeingDrawn(art: Art): boolean {
  return art.state === 'queued' && !art.manifestUrl
}

export function artCheckInMs(checksDone: number, everyMs: number): number {
  return checksDone < quickChecks ? everyMs : everyMs * slowEvery
}

// calls check when the wait is over and the tab is shown, which a tab in the background is not: it checks when it is
// looked at again
function whenShownAfter(waitMs: number, check: () => void): () => void {
  let isDue = false

  const onVisibilityChange = () => {
    if (isDue && document.visibilityState === 'visible') {
      isDue = false
      check()
    }
  }

  const timer = setTimeout(() => {
    isDue = true
    onVisibilityChange()
  }, waitMs)

  document.addEventListener('visibilitychange', onVisibilityChange)

  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}

// polls while the replay worker draws the art, so the legends show up without a reload
export function useMatchArt(matchId: string, firstArt: Art): Art {
  const { readMatchArt, artCheckEveryMs } = useStageTools()
  const [art, setArt] = useState(firstArt)
  const isWaiting = isBeingDrawn(art)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    let isStopped = false
    let checksDone = 0
    let stopWaiting = whenShownAfter(artCheckInMs(checksDone, artCheckEveryMs), startCheck)

    // check never rejects, a failed read just counts as a check
    function startCheck() {
      void check()
    }

    async function check() {
      checksDone++

      const next = await readMatchArt(matchId).catch((error: unknown) => {
        console.error(`check the art of match ${matchId}:`, error)

        return null
      })

      if (isStopped) {
        return
      }

      if (next && !isBeingDrawn(next)) {
        return setArt(next)
      }

      stopWaiting = whenShownAfter(artCheckInMs(checksDone, artCheckEveryMs), startCheck)
    }

    return () => {
      isStopped = true
      stopWaiting()
    }
  }, [isWaiting, matchId, readMatchArt, artCheckEveryMs])

  return art
}

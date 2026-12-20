import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect, useState } from 'react'
import { useStageTools } from './stage-tools'

type Art = MatchDetailContract['art']

// about five minutes at ten seconds apart; art that takes longer shows on the next visit
const artChecks = 30

// a queued export with an earlier manifest already has art to show
function isBeingDrawn(art: Art): boolean {
  return art.state === 'queued' && !art.manifestUrl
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
    let checksLeft = artChecks
    let timer = setTimeout(startCheck, artCheckEveryMs)

    // check never rejects, a failed read just counts as a check
    function startCheck() {
      void check()
    }

    async function check() {
      checksLeft--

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

      if (checksLeft > 0) {
        timer = setTimeout(startCheck, artCheckEveryMs)
      }
    }

    return () => {
      isStopped = true
      clearTimeout(timer)
    }
  }, [isWaiting, matchId, readMatchArt, artCheckEveryMs])

  return art
}

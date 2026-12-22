import type { MatchDetailContract } from '@brawltome/contracts'
import { useEffect, useState } from 'react'
import { repeatCheck } from '../repeat-check'
import { useStageTools } from './stage-tools'

type Art = MatchDetailContract['art']

// a queued export with an earlier manifest already has art to show
function isBeingDrawn(art: Art): boolean {
  return art.state === 'queued' && !art.manifestUrl
}

// polls while the replay worker draws the art, so the legends show up without a reload. half of all matches are drawn
// within 79 s and nine in ten within 17 minutes, so most are there within the quick checks
export function useMatchArt(matchId: string, firstArt: Art): Art {
  const { readMatchArt, artCheckEveryMs } = useStageTools()
  const [art, setArt] = useState(firstArt)
  const isWaiting = isBeingDrawn(art)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    async function takeArtOnceDrawn(signal: AbortSignal): Promise<boolean> {
      const next = await readMatchArt(matchId)

      if (signal.aborted || !next || isBeingDrawn(next)) {
        return false
      }

      setArt(next)

      return true
    }

    return repeatCheck({
      everyMs: artCheckEveryMs,
      name: `check the art of match ${matchId}`,
      check: takeArtOnceDrawn,
    })
  }, [isWaiting, matchId, readMatchArt, artCheckEveryMs])

  return art
}

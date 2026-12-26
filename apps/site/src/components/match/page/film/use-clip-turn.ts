import { useCallback, useState } from 'react'
import type { Clip } from '../clips/clip'
import { inTurn } from './film-pieces'

type ClipTurn = {
  // which of the clips is on, and the clip itself; null when there are none
  index: number
  clip: Clip | null
  goOn: () => void
}

// the clips of a mark take turns: its first when it is pointed at, and the next each time one ends
export function useClipTurn(clips: Clip[] | null): ClipTurn {
  const [kept, setKept] = useState(clips)
  const [ended, setEnded] = useState(0)
  const goOn = useCallback(() => setEnded((now) => now + 1), [])

  if (clips !== kept) {
    setKept(clips)
    setEnded(0)
  }

  const index = inTurn(clips?.length ?? 0, clips === kept ? ended : 0)

  return { index, clip: clips?.[index] ?? null, goOn }
}

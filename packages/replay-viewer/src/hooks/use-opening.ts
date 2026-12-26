import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { useCallback, useRef, useState } from 'react'

export type Opening = {
  // false from a first frame the art couldn't draw whole until one it could: a page that opens a match at a moment
  // waits for that moment's art. from then on the match stays open
  isOpen: boolean
  onWaitingChange: (isWaiting: boolean) => void
}

// useOpening keeps a match closed until its art has drawn a whole frame of it, and passes on whether a frame waits
export function useOpening(timeline: ReplayTimelineInput, setWaiting: (isWaiting: boolean) => void): Opening {
  const openedRef = useRef<ReplayTimelineInput | null>(null)
  const [closed, setClosed] = useState<ReplayTimelineInput | null>(null)

  const onWaitingChange = useCallback(
    (isWaiting: boolean) => {
      setWaiting(isWaiting)

      if (openedRef.current === timeline) {
        return
      }

      openedRef.current = isWaiting ? null : timeline
      setClosed(isWaiting ? timeline : null)
    },
    [timeline, setWaiting],
  )

  return { isOpen: closed !== timeline, onWaitingChange }
}

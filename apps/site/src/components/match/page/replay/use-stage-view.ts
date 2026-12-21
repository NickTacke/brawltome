import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useLatest } from '../use-latest'

// enough of the stage to follow the match on
const seenShare = 0.6

type StageView = { stageRef: RefObject<HTMLElement | null>; onLeave: () => void }

// knows whether the replay can be seen. a replay nobody sees is stopped, and one asked for from further down the page
// begins once the page has got to it
export function useStageView({ stageRef, onLeave }: StageView) {
  const isSeenRef = useRef(true)
  const waitingRef = useRef<(() => void) | null>(null)
  const onLeaveRef = useLatest(onLeave)

  useEffect(() => {
    const stage = stageRef.current

    if (!stage) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const share = entries.at(-1)?.intersectionRatio ?? 0
        const wasSeen = isSeenRef.current

        if (share >= seenShare) {
          isSeenRef.current = true
          waitingRef.current?.()
          waitingRef.current = null
        } else if (share === 0) {
          isSeenRef.current = false

          if (wasSeen) {
            onLeaveRef.current()
          }
        }
      },
      { threshold: [0, seenShare] },
    )

    observer.observe(stage)

    return () => observer.disconnect()
  }, [stageRef, onLeaveRef])

  const isSeen = useCallback(() => isSeenRef.current, [])

  const whenSeen = useCallback((run: () => void) => {
    if (isSeenRef.current) {
      waitingRef.current = null
      run()

      return
    }

    waitingRef.current = run
  }, [])

  return { isSeen, whenSeen }
}

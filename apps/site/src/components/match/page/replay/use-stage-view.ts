import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useLatest } from '../use-latest'

// enough of the stage to follow the match on
const seenShare = 0.6

type StageView = { stageRef: RefObject<HTMLElement | null>; onLeave: () => void }

// says whether the replay can be seen, and stops one nobody sees
export function useStageView({ stageRef, onLeave }: StageView): () => boolean {
  const isSeenRef = useRef(true)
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

  return useCallback(() => isSeenRef.current, [])
}

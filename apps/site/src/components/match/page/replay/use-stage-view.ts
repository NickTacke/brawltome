import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useLatest } from '../use-latest'

// enough of the stage to follow the match on
const seenShare = 0.6
// how finely the browser tells of a stage moving in and out of view
const viewShares = Array.from({ length: 21 }, (_, index) => index / 20)

type StageView = { stageRef: RefObject<HTMLElement | null>; onLeave: () => void }

// how much of the stage is in view, out of the most a window that may be lower than the stage can show
function shareInView({ intersectionRect, boundingClientRect, rootBounds }: IntersectionObserverEntry): number {
  const windowHeight = rootBounds?.height ?? window.innerHeight
  const mostHeight = Math.min(boundingClientRect.height, windowHeight)

  return mostHeight > 0 ? intersectionRect.height / mostHeight : 0
}

// says whether the replay can be seen, and stops one nobody sees
export function useStageView({ stageRef, onLeave }: StageView): () => boolean {
  const isSeenRef = useRef(true)
  const onLeaveRef = useLatest(onLeave)

  // a replay in fullscreen is out of the page, which has an empty place left there
  const isFullscreen = useCallback(() => stageRef.current?.contains(document.fullscreenElement) ?? false, [stageRef])

  useEffect(() => {
    const stage = stageRef.current

    if (!stage) {
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)

        if (!entry || isFullscreen()) {
          return
        }

        const share = shareInView(entry)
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
      { threshold: viewShares },
    )

    observer.observe(stage)

    return () => observer.disconnect()
  }, [stageRef, onLeaveRef, isFullscreen])

  return useCallback(() => isFullscreen() || isSeenRef.current, [isFullscreen])
}

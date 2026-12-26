import type { RefObject } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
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

// the header over the stage can leave a low window no room for most of it, and at the top there is no more to come
function isAtTop(share: number): boolean {
  return share > 0 && window.scrollY <= 0
}

// the same, asked of the page itself
function shareOnScreen(stage: HTMLElement): number {
  const { top, bottom, height } = stage.getBoundingClientRect()
  const seenHeight = Math.min(bottom, window.innerHeight) - Math.max(top, 0)

  return height > 0 ? Math.max(seenHeight, 0) / Math.min(height, window.innerHeight) : 1
}

function isOffScreen(stage: HTMLElement): boolean {
  const { top, bottom, height } = stage.getBoundingClientRect()

  return height > 0 && (bottom <= 0 || top >= window.innerHeight)
}

// knows whether the replay can be seen. a replay nobody sees is stopped, and one asked for from further down the page
// begins once the page has got to it
export function useStageView({ stageRef, onLeave }: StageView) {
  const isSeenRef = useRef(true)
  const [isInView, setIsInView] = useState(true)
  const waitingRef = useRef<(() => void) | null>(null)
  const onLeaveRef = useLatest(onLeave)

  // a replay in fullscreen is out of the page, which has an empty place left there
  const isFullscreen = useCallback(() => stageRef.current?.contains(document.fullscreenElement) ?? false, [stageRef])

  useEffect(() => {
    const stage = stageRef.current

    if (!stage) {
      return
    }

    const arrive = () => {
      isSeenRef.current = true
      waitingRef.current?.()
      waitingRef.current = null
    }

    // the last pixels to the top of a low window may cross no threshold, so nothing else would tell of them
    const onScroll = () => {
      if (waitingRef.current && window.scrollY <= 0 && !isOffScreen(stage)) {
        arrive()
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)

        if (!entry || isFullscreen()) {
          return
        }

        const share = shareInView(entry)
        const wasSeen = isSeenRef.current

        setIsInView(share > 0)

        if (share >= seenShare || isAtTop(share)) {
          arrive()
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
    window.addEventListener('scroll', onScroll, { passive: true })

    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', onScroll)
    }
  }, [stageRef, onLeaveRef, isFullscreen])

  const isSeen = useCallback(() => isFullscreen() || isSeenRef.current, [isFullscreen])

  // too little of it shows to follow the match on
  const isHidden = useCallback(
    () => !isFullscreen() && stageRef.current !== null && shareOnScreen(stageRef.current) < seenShare,
    [isFullscreen, stageRef],
  )

  const whenSeen = useCallback(
    (run: () => void) => {
      // the observer tells of a scroll a frame late, and a press within it would count as one with the stage in view
      if (stageRef.current && isOffScreen(stageRef.current)) {
        isSeenRef.current = false
      }

      if (isSeen()) {
        waitingRef.current = null
        run()

        return
      }

      waitingRef.current = run
    },
    [isSeen, stageRef],
  )

  const forgetWaiting = useCallback(() => {
    waitingRef.current = null
  }, [])

  return { isSeen, isInView, isHidden, whenSeen, forgetWaiting }
}

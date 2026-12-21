import type { RefObject } from 'react'
import { useEffect } from 'react'
import type { ViewerReviewMode } from './use-viewer-review'

const typedTags = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

function reviewActionOf(review: ViewerReviewMode, event: KeyboardEvent): (() => void) | undefined {
  const isTyping = event.target instanceof HTMLElement && typedTags.has(event.target.tagName)
  const hasModifier = event.ctrlKey || event.metaKey || event.altKey || event.shiftKey

  if (!review.isReview || isTyping || hasModifier || event.defaultPrevented) {
    return undefined
  }

  const actions: Record<string, () => void> = {
    n: () => review.step(1),
    p: () => review.step(-1),
    r: review.replay,
    Escape: review.leave,
  }

  return actions[event.key.length === 1 ? event.key.toLowerCase() : event.key]
}

// during a review N and P step between the stops, R plays the stop again and Esc leaves, with focus in the replay.
// they are kept from the viewer, whose N and P count from the clock rather than the stop
export function useReviewKeys(frameRef: RefObject<HTMLDivElement | null>, review: ViewerReviewMode) {
  useEffect(() => {
    const frame = frameRef.current

    if (!frame) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const action = reviewActionOf(review, event)

      if (!action) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      action()
    }

    frame.addEventListener('keydown', onKeyDown)

    return () => frame.removeEventListener('keydown', onKeyDown)
  }, [frameRef, review])
}

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import type { ViewerReviewMode } from './use-viewer-review'

// inputs that take whatever is typed, as the viewer counts them; a checkbox in its View menu doesn't
const typedInputs = new Set([
  'text',
  'search',
  'email',
  'url',
  'tel',
  'password',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
])

function isTypedInto(target: EventTarget | null): boolean {
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true
  }

  if (target instanceof HTMLElement && target.isContentEditable) {
    return true
  }

  return target instanceof HTMLInputElement && typedInputs.has(target.type)
}

function reviewActionOf(review: ViewerReviewMode, event: KeyboardEvent): (() => void) | undefined {
  const isTyping = isTypedInto(event.target)
  const hasModifier = event.ctrlKey || event.metaKey || event.altKey

  if (!review.isReview || isTyping || hasModifier) {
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

// the keys are the replay's while focus is inside it, or while nothing has focus and it was clicked last, as the
// viewer decides for its own keys
function isReplayKey(frame: HTMLElement, wasClickedLast: boolean): boolean {
  const focused = document.activeElement
  const isIdle = focused === null || focused === document.body

  return (focused !== null && frame.contains(focused)) || (isIdle && wasClickedLast)
}

// during a review N and P step between the stops, R plays the stop again and Esc leaves. they are taken before the
// viewer sees them, as its N and P count from the clock rather than the stop. an Esc that closes a menu in the replay
// only closes it: the menu is seen open before its own listener runs, and the review acts on the bubble
export function useReviewKeys(frameRef: RefObject<HTMLDivElement | null>, review: ViewerReviewMode) {
  const reviewRef = useRef(review)

  useEffect(() => {
    reviewRef.current = review
  }, [review])

  useEffect(() => {
    let wasClickedLast = false

    const onPointerDown = (event: PointerEvent) => {
      wasClickedLast = event.target instanceof Node && frameRef.current?.contains(event.target) === true
    }

    const take = (event: KeyboardEvent) => {
      const frame = frameRef.current
      const action = frame && isReplayKey(frame, wasClickedLast) ? reviewActionOf(reviewRef.current, event) : undefined

      if (!action) {
        return
      }

      event.preventDefault()
      event.stopPropagation()
      action()
    }

    const closingEscapes = new WeakSet<KeyboardEvent>()

    const onKeyDownCapture = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return take(event)
      }

      if (frameRef.current?.querySelector('[aria-expanded="true"]')) {
        closingEscapes.add(event)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !closingEscapes.has(event)) {
        take(event)
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDownCapture, { capture: true })
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDownCapture, { capture: true })
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [frameRef])
}

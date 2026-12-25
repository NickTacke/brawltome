import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// how long the pointer and the keys are left alone before the controls go
export const IDLE_MS = 2500

// how long a tap's click may follow the finger that lifts
const CLICK_WAIT_MS = 400

export type IdleControls = {
  // the controls have gone
  isIdle: boolean
  // a press just brought them back. they take nothing until its click is over, or it would land on a button that
  // wasn't there when the finger came down
  isWaking: boolean
}

type Spot = { x: number; y: number }

// scrolling the page's content counts too, and must never wait for this
const passive = { capture: true, passive: true }

// what lies under a still pointer changing also counts as a move for the browser, and must not bring the controls back
function hasMoved(from: Spot | null, event: PointerEvent): boolean {
  return from === null || from.x !== event.screenX || from.y !== event.screenY
}

// says when the controls over a playing fullscreen stage can go: nothing moved, pressed or typed for a moment, no menu
// open and no clip being picked. isWatching is false while they have to stay
export function useIdleControls(rootRef: RefObject<HTMLElement | null>, isWatching: boolean): IdleControls {
  const [isIdle, setIdle] = useState(false)
  const [isWaking, setWaking] = useState(false)

  useEffect(() => {
    if (!isWatching) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let clickTimer: ReturnType<typeof setTimeout> | undefined
    let isResting = false
    let spot: Spot | null = null
    let isHeld = false

    const rest = () => {
      const isInUse = Boolean(rootRef.current?.querySelector('.btv-menu-panel, .btv-save-line[data-part="clip"]'))

      if (isHeld || isInUse) {
        timer = setTimeout(rest, IDLE_MS)

        return
      }

      isResting = true
      setIdle(true)
    }

    const wake = () => {
      clearTimeout(timer)
      timer = setTimeout(rest, IDLE_MS)
      isResting = false
      setIdle(false)
    }

    const endWaking = () => {
      clearTimeout(clickTimer)
      setWaking(false)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (hasMoved(spot, event)) {
        spot = { x: event.screenX, y: event.screenY }
        wake()
      }
    }

    const onPointerDown = () => {
      clearTimeout(clickTimer)
      isHeld = true
      setWaking(isResting)
      wake()
    }

    // the click comes after this, or not at all when the finger moved or stayed too long
    const onPointerUp = () => {
      isHeld = false
      clickTimer = setTimeout(endWaking, CLICK_WAIT_MS)
      wake()
    }

    const onPointerCancel = () => {
      isHeld = false
      endWaking()
      wake()
    }

    wake()
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    window.addEventListener('click', endWaking, true)
    window.addEventListener('keydown', wake, true)
    window.addEventListener('wheel', wake, passive)
    window.addEventListener('touchmove', wake, passive)

    return () => {
      clearTimeout(timer)
      endWaking()
      setIdle(false)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerCancel)
      window.removeEventListener('click', endWaking, true)
      window.removeEventListener('keydown', wake, true)
      window.removeEventListener('wheel', wake, passive)
      window.removeEventListener('touchmove', wake, passive)
    }
  }, [rootRef, isWatching])

  return { isIdle, isWaking }
}

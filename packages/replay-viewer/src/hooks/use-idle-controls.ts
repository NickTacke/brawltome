import type { RefObject } from 'react'
import { useEffect, useState } from 'react'

// how long the pointer and the keys are left alone before the controls go
export const IDLE_MS = 2500

type Spot = { x: number; y: number }

// what lies under a still pointer changing also counts as a move for the browser, and must not bring the controls back
function hasMoved(from: Spot | null, event: PointerEvent): boolean {
  return from === null || from.x !== event.screenX || from.y !== event.screenY
}

// says when the controls over a playing fullscreen stage can go: nothing moved, pressed or typed for a moment, and no
// menu open. isWatching is false while they have to stay
export function useIdleControls(rootRef: RefObject<HTMLElement | null>, isWatching: boolean): boolean {
  const [isIdle, setIdle] = useState(false)

  useEffect(() => {
    if (!isWatching) {
      return
    }

    let timer: ReturnType<typeof setTimeout> | undefined
    let spot: Spot | null = null
    let isHeld = false

    const rest = () => {
      const isMenuOpen = Boolean(rootRef.current?.querySelector('.btv-view-panel'))

      if (isHeld || isMenuOpen) {
        timer = setTimeout(rest, IDLE_MS)

        return
      }

      setIdle(true)
    }

    const wake = () => {
      clearTimeout(timer)
      timer = setTimeout(rest, IDLE_MS)
      setIdle(false)
    }

    const onPointerMove = (event: PointerEvent) => {
      if (hasMoved(spot, event)) {
        spot = { x: event.screenX, y: event.screenY }
        wake()
      }
    }

    const onPointerDown = () => {
      isHeld = true
      wake()
    }

    const onPointerUp = () => {
      isHeld = false
      wake()
    }

    wake()
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('keydown', wake, true)

    return () => {
      clearTimeout(timer)
      setIdle(false)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('keydown', wake, true)
    }
  }, [rootRef, isWatching])

  return isIdle
}

import type { MouseEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'

// after the pointer last moved over the stage
const idleMs = 2500
// a press on the controls must not play or pause, and on a phone they lie under the picture in the same element
const picture = '[data-stage-window]'

type StageControlsOptions = {
  isPlaying: boolean
  onToggle: () => void
  isPhone: boolean
  isFullscreen: boolean
  isAtStop: boolean
}

type ShownReasons = StageControlsOptions & { isAwake: boolean; isHeld: boolean; isPressed: boolean }

// fullscreen hides them on a pause too, as only the picture is left to look at, unless a review's card explains a stop
function isShownBy(reasons: ShownReasons): boolean {
  if (reasons.isPhone || reasons.isAwake || reasons.isHeld || reasons.isPressed) {
    return true
  }

  if (reasons.isFullscreen) {
    return reasons.isAtStop
  }

  return !reasons.isPlaying
}

// on a phone the controls always show, so the first tap on the picture already pauses
export function useStageControls(options: StageControlsOptions) {
  const { onToggle, isFullscreen } = options
  const [isAwake, setIsAwake] = useState(false)
  const [isHeld, setIsHeld] = useState(false)
  const [isPressed, setIsPressed] = useState(false)
  const [wasFullscreen, setWasFullscreen] = useState(isFullscreen)
  const idleTimer = useRef<number | null>(null)
  // on a touch screen the first tap only brings the controls back
  const wasShownOnPress = useRef(true)
  const isShown = isShownBy({ ...options, isAwake, isHeld, isPressed })

  function stopTimer() {
    if (idleTimer.current !== null) {
      window.clearTimeout(idleTimer.current)
    }
  }

  function wake() {
    stopTimer()
    setIsAwake(true)
    idleTimer.current = window.setTimeout(() => setIsAwake(false), idleMs)
  }

  function press(event: PointerEvent) {
    wasShownOnPress.current = isShown || event.pointerType === 'mouse'
    // the browser's context menu swallows the right button's release
    setIsPressed(event.button === 0)
    wake()
  }

  // the scrubber captures the pointer and its events bubble up here, so a press ends here too
  function release() {
    setIsPressed(false)
    wake()
  }

  // a lifting finger also fires pointerleave, so only a mouse hides the controls at once
  function leave(event: PointerEvent) {
    setIsPressed(false)

    if (event.pointerType === 'mouse') {
      setIsAwake(false)
    }
  }

  function click(event: MouseEvent) {
    const isOnPicture = event.target instanceof Element && event.target.closest(picture) !== null

    if (isOnPicture && wasShownOnPress.current) {
      onToggle()
    }
  }

  // entering or leaving fullscreen rebuilds the controls away from the pointer, so pointerleave never fires
  if (wasFullscreen !== isFullscreen) {
    setWasFullscreen(isFullscreen)
    setIsHeld(false)
    setIsPressed(false)
  }

  useEffect(
    () => () => {
      if (idleTimer.current !== null) {
        window.clearTimeout(idleTimer.current)
      }
    },
    [],
  )

  return {
    isShown,
    // while the pointer rests on the controls
    isHeld,
    wake,
    stage: {
      onPointerMove: wake,
      onPointerDown: press,
      onPointerUp: release,
      onPointerCancel: release,
      onPointerLeave: leave,
      onClick: click,
    },
    bar: { onPointerEnter: () => setIsHeld(true), onPointerLeave: () => setIsHeld(false) },
  }
}

export type StageControlsState = ReturnType<typeof useStageControls>

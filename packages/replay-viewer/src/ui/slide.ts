import type { MouseEvent, PointerEvent } from 'react'
import { useRef } from 'react'

// a finger that moved this far sideways is dragging, not scrolling or tapping
const DRAG_PX = 6

type Press = { id: number; startX: number; startY: number; startPercent: number; isDragging: boolean }

function percentAt({ clientX, currentTarget }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect()
  const share = width > 0 ? (clientX - left) / width : 0

  return Math.round(Math.min(Math.max(share, 0), 1) * 100)
}

// the range input under it takes the keys from there on, as it would when it is pressed itself
const onMouseDown = (event: MouseEvent<HTMLElement>) => {
  event.preventDefault()
  event.currentTarget.querySelector('input')?.focus({ preventScroll: true })
}

// useSlide drags a bar from anywhere on it. a range input alone jumps to where a finger lands, also when that finger
// goes on to scroll what the bar lies in
export function useSlide(percent: number, onPercent: (percent: number) => void) {
  const pressRef = useRef<Press | undefined>(undefined)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return
    }

    const isMouse = event.pointerType === 'mouse'

    pressRef.current = {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPercent: percent,
      isDragging: isMouse,
    }

    event.currentTarget.setPointerCapture(event.pointerId)

    if (isMouse) {
      onPercent(percentAt(event))
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const { current: press } = pressRef

    if (press?.id !== event.pointerId) {
      return
    }

    const sideways = Math.abs(event.clientX - press.startX)

    press.isDragging ||= sideways >= DRAG_PX && sideways > Math.abs(event.clientY - press.startY)

    if (press.isDragging) {
      onPercent(percentAt(event))
    }
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (pressRef.current?.id === event.pointerId) {
      onPercent(percentAt(event))
      pressRef.current = undefined
    }
  }

  // the browser took the finger to scroll, so what it changed on its way is put back
  const onPointerCancel = () => {
    if (pressRef.current?.isDragging) {
      onPercent(pressRef.current.startPercent)
    }

    pressRef.current = undefined
  }

  return { onMouseDown, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
}

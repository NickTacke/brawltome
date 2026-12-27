import type { PointerEvent } from 'react'
import { useRef } from 'react'

// a finger that moved this far sideways is dragging, not scrolling or tapping
const DRAG_PX = 6

type Press = { id: number; startX: number; isDragging: boolean }

function percentAt({ clientX, currentTarget }: PointerEvent<HTMLElement>): number {
  const { left, width } = currentTarget.getBoundingClientRect()
  const share = width > 0 ? (clientX - left) / width : 0

  return Math.round(Math.min(Math.max(share, 0), 1) * 100)
}

// useSlide drags a bar from anywhere on it. a range input alone jumps to where a finger lands, also when that finger
// goes on to scroll what the bar lies in
export function useSlide(onPercent: (percent: number) => void) {
  const pressRef = useRef<Press | undefined>(undefined)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) {
      return
    }

    const isMouse = event.pointerType === 'mouse'

    pressRef.current = { id: event.pointerId, startX: event.clientX, isDragging: isMouse }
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

    press.isDragging ||= Math.abs(event.clientX - press.startX) >= DRAG_PX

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

  // the browser took the finger to scroll
  const onPointerCancel = () => {
    pressRef.current = undefined
  }

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel }
}

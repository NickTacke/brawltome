import type { PointerEvent } from 'react'
import { useRef, useState } from 'react'
import { faceNear, pressFace } from './ko-tap'
import { shareOf } from './timeline-place'

// a finger that moved less than this is still tapping
const tapSlopPx = 8

type Tap = { face: HTMLButtonElement; clientX: number }

// a press on the line goes to its moment and a drag follows the pointer. a finger's tap on or near a KO's face plays
// that KO instead: the face can stand seconds after it, and on a small line it is too small to be pressed itself
export function useTimePointer(durationMs: number, onSeek: (timeMs: number) => void) {
  const trackRef = useRef<HTMLDivElement>(null)
  const facesRef = useRef<HTMLDivElement>(null)
  const tapRef = useRef<Tap | null>(null)
  const [hoverMs, setHoverMs] = useState<number | null>(null)

  const timeAt = (event: PointerEvent) => {
    const box = trackRef.current?.getBoundingClientRect()

    return box && box.width > 0 ? shareOf(event.clientX - box.left, box.width) * durationMs : 0
  }

  const faceUnder = ({ pointerType, clientX }: PointerEvent) =>
    pointerType === 'touch' ? faceNear(clientX, [...(facesRef.current?.querySelectorAll('button') ?? [])]) : null

  return {
    trackRef,
    facesRef,
    hoverMs,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) {
          return
        }

        event.currentTarget.setPointerCapture(event.pointerId)

        const face = faceUnder(event)

        tapRef.current = face ? { face, clientX: event.clientX } : null

        if (!face) {
          onSeek(timeAt(event))
        }
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        const isDragging = event.currentTarget.hasPointerCapture(event.pointerId)
        const tap = tapRef.current

        setHoverMs(isDragging ? null : timeAt(event))

        if (!isDragging || (tap && Math.abs(event.clientX - tap.clientX) < tapSlopPx)) {
          return
        }

        tapRef.current = null
        onSeek(timeAt(event))
      },
      onPointerUp: () => {
        const tap = tapRef.current

        tapRef.current = null

        if (tap) {
          pressFace(tap.face)
        }
      },
      onPointerCancel: () => {
        tapRef.current = null
      },
      onPointerLeave: () => setHoverMs(null),
    },
  }
}

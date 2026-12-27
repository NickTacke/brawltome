import type { PointerEvent } from 'react'
import { useRef, useState } from 'react'
import { faceNear, pressFace } from './ko-tap'
import { shareOf } from './timeline-place'

// a finger that moved less than this is still tapping
const tapSlopPx = 8

// the pointer that is down on the line. face is the KO it can still be tapping, until it drags
type Press = { pointerId: number; clientX: number; face: HTMLButtonElement | null }

// a press on the line goes to its moment and a drag follows the pointer. a finger's tap on or near a KO's face plays
// that KO instead: the face can stand seconds after it, and on a small line it is too small to be pressed itself
export function useTimePointer(durationMs: number, onSeek: (timeMs: number) => void) {
  const trackRef = useRef<HTMLDivElement>(null)
  const facesRef = useRef<HTMLDivElement>(null)
  const pressRef = useRef<Press | null>(null)
  const [hoverMs, setHoverMs] = useState<number | null>(null)

  const timeAt = (event: PointerEvent) => {
    const box = trackRef.current?.getBoundingClientRect()

    return box && box.width > 0 ? shareOf(event.clientX - box.left, box.width) * durationMs : 0
  }

  const faceUnder = ({ pointerType, clientX }: PointerEvent) =>
    pointerType === 'touch' ? faceNear(clientX, [...(facesRef.current?.querySelectorAll('button') ?? [])]) : null

  const endPress = (event: PointerEvent) => {
    if (pressRef.current?.pointerId === event.pointerId) {
      pressRef.current = null
    }
  }

  return {
    trackRef,
    facesRef,
    hoverMs,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
        const line = event.currentTarget
        // a second finger changes nothing while the first is down
        const isTaken = pressRef.current !== null && line.hasPointerCapture(pressRef.current.pointerId)

        if (event.button !== 0 || isTaken) {
          return
        }

        const { pointerId, clientX } = event
        const face = faceUnder(event)

        line.setPointerCapture(pointerId)
        pressRef.current = { pointerId, clientX, face }

        if (!face) {
          onSeek(timeAt(event))
        }
      },
      onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
        const press = pressRef.current

        if (!press) {
          setHoverMs(timeAt(event))

          return
        }

        setHoverMs(null)

        const isTapping = press.face !== null && Math.abs(event.clientX - press.clientX) < tapSlopPx

        if (press.pointerId !== event.pointerId || isTapping) {
          return
        }

        press.face = null
        onSeek(timeAt(event))
      },
      onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
        const press = pressRef.current

        if (press?.pointerId !== event.pointerId) {
          return
        }

        pressRef.current = null

        if (press.face) {
          pressFace(press.face)
        }
      },
      onLostPointerCapture: endPress,
      onPointerCancel: endPress,
      onPointerLeave: () => setHoverMs(null),
    },
  }
}

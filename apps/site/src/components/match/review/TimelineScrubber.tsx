import type { KeyboardEvent, PointerEvent } from 'react'
import { useRef } from 'react'

type TimelineScrubberProps = {
  label: string
  timeMs: number
  durationMs: number
  onSeek: (timeMs: number) => void
  // the match runs from top to bottom
  isUpright?: boolean
  title?: string
  // moves with the arrow keys, Page Up and Page Down, Home and End once clicked, where no other keys move the replay
  hasKeys?: boolean
}

const keySteps: Record<string, number> = { ArrowLeft: -1000, ArrowDown: -1000, ArrowRight: 1000, ArrowUp: 1000 }
const pageSteps: Record<string, number> = { PageDown: -10_000, PageUp: 10_000 }

function keyTarget(key: string, timeMs: number, durationMs: number): number | undefined {
  if (key === 'Home') {
    return 0
  }

  if (key === 'End') {
    return durationMs
  }

  const step = keySteps[key] ?? pageSteps[key]

  return step === undefined ? undefined : Math.min(Math.max(timeMs + step, 0), durationMs)
}

type Point = { x: number; y: number }

function movedFrom(start: Point, event: PointerEvent, isUpright: boolean): { along: number; across: number } {
  const movedX = Math.abs(event.clientX - start.x)
  const movedY = Math.abs(event.clientY - start.y)

  return isUpright ? { along: movedY, across: movedX } : { along: movedX, across: movedY }
}

// a finger may be starting to scroll the page, which the browser is left to do across the scrubber, so a touch seeks
// once it moves along the scrubber, or where it lifts
export function TimelineScrubber({
  label,
  timeMs,
  durationMs,
  onSeek,
  isUpright = false,
  title,
  hasKeys = false,
}: TimelineScrubberProps) {
  // null once the finger scrubs
  const fingerStart = useRef<Point | null>(null)

  function seekAt(event: PointerEvent<HTMLDivElement>) {
    const track = event.currentTarget.getBoundingClientRect()
    const share = isUpright ? (event.clientY - track.top) / track.height : (event.clientX - track.left) / track.width

    onSeek(share * durationMs)
  }

  function scrub(event: PointerEvent<HTMLDivElement>) {
    if (event.buttons !== 1) {
      return
    }

    const start = fingerStart.current

    if (start) {
      const moved = movedFrom(start, event, isUpright)

      if (moved.along <= moved.across) {
        return
      }

      fingerStart.current = null
    }

    seekAt(event)
  }

  // the capture keeps the drag going when the pointer leaves the plot
  function grab(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)

    if (event.pointerType === 'touch') {
      fingerStart.current = { x: event.clientX, y: event.clientY }

      return
    }

    seekAt(event)
  }

  function lift(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch') {
      seekAt(event)
    }

    fingerStart.current = null
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    // an arrow with Alt is the browser's back and forward, with Cmd a jump in a field
    const hasModifier = event.altKey || event.ctrlKey || event.metaKey
    const target = hasKeys && !hasModifier ? keyTarget(event.key, timeMs, durationMs) : undefined

    if (target === undefined) {
      return
    }

    event.preventDefault()
    onSeek(target)
  }

  // the browser took the press over as a page scroll
  function cancel() {
    fingerStart.current = null
  }

  return (
    <div
      role="slider"
      tabIndex={-1}
      aria-label={label}
      aria-orientation={isUpright ? 'vertical' : 'horizontal'}
      aria-valuemin={0}
      aria-valuemax={durationMs}
      aria-valuenow={Math.round(timeMs)}
      title={title}
      onPointerDown={grab}
      onPointerMove={scrub}
      onPointerUp={lift}
      onPointerCancel={cancel}
      onKeyDown={move}
      className={`absolute inset-0 select-none ${isUpright ? 'cursor-row-resize touch-pan-x' : 'cursor-col-resize touch-pan-y'}`}
    />
  )
}

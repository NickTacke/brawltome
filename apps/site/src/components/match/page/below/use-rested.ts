import type { FocusEvent, MouseEvent, PointerEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { CLOSE_AFTER_MS, OPEN_AFTER_MS } from '../clips/pointing'
import type { Point } from '../replay/point'
import type { Area } from './aim'
import { isHeadedFor, leastMovePx } from './aim'

// a pointer on its way past has to stand still this long on what it crosses before that counts as pointed at
export const PASSING_AFTER_MS = 260
// one that only goes fast, wherever to, has to slow down for this long
export const FAST_AFTER_MS = 120
// faster than this, in pixels a second, a pointer is going somewhere and not looking
const fastPxPerSec = 320
// a heading is no older than this: a pointer that has stopped is on its way nowhere
const headingLastsMs = 140

export type RestProps = {
  onPointerEnter: (event: PointerEvent<HTMLElement>) => void
  onPointerMove: (event: PointerEvent<HTMLElement>) => void
  onPointerLeave: (event: PointerEvent<HTMLElement>) => void
  onFocus: (event: FocusEvent<HTMLElement>) => void
  onBlur: () => void
}

// for what can be pressed too
export type PressProps = RestProps & {
  onPointerDown: (event: PointerEvent<HTMLElement>) => void
  onClick: (event: MouseEvent<HTMLElement>) => void
}

type Rested<Target> = {
  // what the pointer rests on, or the keyboard is at
  rested: Target | null
  // key tells two targets apart. passedFor names the part of the page a pointer may be on its way to over this
  // target, which then waits for it to stop
  restPropsOf: (target: Target, key: string, passedFor?: () => Area | null) => RestProps
  // nothing is rested on until the pointer or the keyboard comes to something again
  forget: () => void
}

type Heading = { from: Point; afterMs: number; atMs: number }

function pointOf({ clientX, clientY }: PointerEvent<HTMLElement>): Point {
  return { x: clientX, y: clientY }
}

// how long a pointer that moved so far in so long has to stay before it counts as resting
function waitOf(from: Point, to: Point, passedMs: number, area: Area | null): number {
  if (area && isHeadedFor(from, to, area)) {
    return PASSING_AFTER_MS
  }

  const isFast = passedMs > 0 && (Math.hypot(to.x - from.x, to.y - from.y) / passedMs) * 1000 > fastPxPerSec

  return isFast ? FAST_AFTER_MS : OPEN_AFTER_MS
}

// how long the pointer has to stay on what it is on, from how it moved since the last look
function useWait() {
  const headingRef = useRef<Heading | null>(null)

  return (event: PointerEvent<HTMLElement>, area: Area | null): number => {
    const at = pointOf(event)
    const before = headingRef.current

    if (!before) {
      headingRef.current = { from: at, afterMs: OPEN_AFTER_MS, atMs: event.timeStamp }

      return OPEN_AFTER_MS
    }

    const passedMs = event.timeStamp - before.atMs

    // too small a move to tell: what the last one said holds, for a moment
    if (Math.hypot(at.x - before.from.x, at.y - before.from.y) < leastMovePx) {
      return passedMs < headingLastsMs ? before.afterMs : OPEN_AFTER_MS
    }

    const afterMs = waitOf(before.from, at, passedMs, area)

    headingRef.current = { from: at, afterMs, atMs: event.timeStamp }

    return afterMs
  }
}

// what the pointer rests on among the things that share one picture. a pointer on its way across starts nothing, and
// the gap between two of them is crossed without going back to nothing. a finger has no hover: its tap is a press
export function useRested<Target>(): Rested<Target> {
  const [rested, setRested] = useState<Target | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined)
  const latestRef = useRef<string | null>(null)
  const waitRef = useRef(0)
  const isLeavingRef = useRef(false)
  const readWait = useWait()

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const wait = (target: Target, afterMs: number) => {
    clearTimeout(timerRef.current)
    waitRef.current = afterMs
    timerRef.current = setTimeout(() => setRested(target), afterMs)
  }

  const enter = (target: Target, key: string, afterMs: number) => {
    const isSame = latestRef.current === key
    const isOnIt = isSame && !isLeavingRef.current
    const isPassing = afterMs > OPEN_AFTER_MS

    // a pointer that goes on over what it is on says nothing new, unless it was on its way past and still is
    if (isOnIt && !isPassing && waitRef.current <= OPEN_AFTER_MS) {
      return
    }

    // back on what is shown already, as after the gap beside it, there is nothing to wait for
    const isBack = isSame && isLeavingRef.current

    isLeavingRef.current = false
    latestRef.current = key
    wait(target, isBack ? 0 : afterMs)
  }

  const forget = () => {
    clearTimeout(timerRef.current)
    latestRef.current = null
    waitRef.current = 0
    isLeavingRef.current = false
    setRested(null)
  }

  const leave = () => {
    clearTimeout(timerRef.current)
    waitRef.current = 0
    isLeavingRef.current = true

    timerRef.current = setTimeout(forget, CLOSE_AFTER_MS)
  }

  return {
    rested,
    forget,
    restPropsOf: (target, key, passedFor) => {
      const point = (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType !== 'touch') {
          enter(target, key, readWait(event, passedFor?.() ?? null))
        }
      }

      return {
        onPointerEnter: point,
        onPointerMove: point,
        onPointerLeave: (event) => {
          if (event.pointerType !== 'touch') {
            leave()
          }
        },
        onFocus: (event) => {
          if (event.currentTarget.matches(':focus-visible')) {
            isLeavingRef.current = false
            latestRef.current = key
            wait(target, 0)
          }
        },
        onBlur: () => {
          // a press moves the focus, which says nothing about what the pointer is on by then
          if (latestRef.current === key) {
            leave()
          }
        },
      }
    },
  }
}

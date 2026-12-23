import type { KeyboardEvent, PointerEvent } from 'react'
import { useState } from 'react'

// past the first the tooltip goes to the left, and only back under the second, so it doesn't flicker between them
const leftFrom = 0.7
const rightUnder = 0.62

type Pointed = { index: number; isShown: boolean; isGliding: boolean; isTooltipOnLeft: boolean }

function nearestPlace(places: number[], x: number): number {
  return places.reduce((nearest, place, index) => {
    // of two at one place the later one is what the line shows
    return Math.abs(place - x) <= Math.abs(places[nearest] - x) ? index : nearest
  }, 0)
}

function placeIn(event: PointerEvent<HTMLElement>): number {
  const box = event.currentTarget.getBoundingClientRect()

  return (event.clientX - box.left) / box.width
}

function steppedIndex(key: string, index: number, last: number): number | null {
  const steps: Record<string, number> = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }
  const next = steps[key]

  return next === undefined ? null : Math.min(Math.max(next, 0), last)
}

// which point of the line is read out: the whole plot answers, not only the line, and the arrow keys step through
export function useChartPointer(places: number[]) {
  const last = places.length - 1
  const [pointed, setPointed] = useState<Pointed>({
    index: last,
    isShown: false,
    isGliding: false,
    isTooltipOnLeft: true,
  })

  function show(index: number) {
    setPointed((before) => ({
      index,
      isShown: true,
      isGliding: before.isShown,
      isTooltipOnLeft: places[index] > (before.isTooltipOnLeft ? rightUnder : leftFrom),
    }))
  }

  function hide() {
    setPointed((before) => ({ ...before, isShown: false }))
  }

  function step(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      hide()

      return
    }

    const index = steppedIndex(event.key, Math.min(pointed.index, last), last)

    if (index !== null) {
      event.preventDefault()
      show(index)
    }
  }

  return {
    // the line can have fewer points than the one before it
    pointed: { ...pointed, index: Math.min(pointed.index, last) },
    handlers: {
      onPointerMove: (event: PointerEvent<HTMLElement>) => show(nearestPlace(places, placeIn(event))),
      onPointerDown: (event: PointerEvent<HTMLElement>) => show(nearestPlace(places, placeIn(event))),
      onPointerLeave: hide,
      onPointerCancel: hide,
      onKeyDown: step,
      onBlur: hide,
    },
  }
}

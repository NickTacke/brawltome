import type { FocusEvent } from 'react'
import { capitalised, countPart, wayWords } from './dodge-parts'
import type { DodgeWay } from './dodge-ways'
import { dodgeWays } from './dodge-ways'
import type { RingRead } from './RingChart'
import { middleArea, reachArea } from './ring-geometry'
import type { WaysProps } from './ways-props'
import { countSaid } from './ways-props'

// where a pointer means a way: the middle for the dodges on the spot, and past it the part of the drawing a way
// points to
function areaOf(way: DodgeWay, { frame, layout }: RingRead): string {
  const middle = layout.inner - 3

  return way === 'spot' ? `ellipse(${middleArea(frame, middle)})` : `polygon(${reachArea(frame, way, middle)})`
}

// the keyboard is on something only when it got there by a key, not by a press
function isByKey({ currentTarget }: FocusEvent<HTMLElement>): boolean {
  return currentTarget.matches(':focus-visible')
}

type WayMarksProps = Pick<WaysProps, 'dodges' | 'who' | 'kept' | 'partPropsOf'> & {
  ring: RingRead
  onFocused: (way: DodgeWay | null) => void
}

// the places to point at and to press, one for every way that has dodges. a clip hides an outline, so the ring
// draws the keyboard's mark itself
export function WayMarks({ dodges, who, kept, partPropsOf, ring, onFocused }: WayMarksProps) {
  return dodgeWays.map((way) => {
    const own = countPart(way, dodges)

    if (own.dodges.length === 0) {
      return null
    }

    const partProps = partPropsOf(way)

    return (
      <button
        key={way}
        type="button"
        data-way={way}
        aria-pressed={kept === way}
        aria-label={`${capitalised(wayWords(way, who))}: ${countSaid(own)}`}
        className="absolute inset-0 cursor-pointer outline-none"
        style={{ clipPath: areaOf(way, ring) }}
        {...partProps}
        onFocus={(event) => {
          partProps.onFocus(event)
          onFocused(isByKey(event) ? way : null)
        }}
        onBlur={() => {
          partProps.onBlur()
          onFocused(null)
        }}
      />
    )
  })
}

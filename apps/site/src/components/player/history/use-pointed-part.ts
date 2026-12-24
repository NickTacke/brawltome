import type { KeyboardEvent, PointerEvent } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { readRootFontSizePx } from '../../root-font-size'
import type { ChartPart } from './chart-parts'
import type { ChartWidth, PartsByWidth } from './chart-widths'
import { widthAt } from './chart-widths'

// as wide as a card and the bars beside it
const roomBesideRem = 30
const roomForCardRem = 11

// where the card fits: over the bars, beside them when the window ends above the graph, or under them on a phone
export type CardPlace = 'above' | 'beside' | 'below'

type Place = { width: ChartWidth; card: CardPlace; isTouch: boolean }

function placeOf(chart: HTMLElement, isTouch: boolean): Place {
  const box = chart.getBoundingClientRect()
  const rem = readRootFontSizePx()
  const widthRem = box.width / rem
  const width = widthAt(widthRem)

  // over the bars it would cover the switch between modes, which a finger can't look behind
  if (isTouch) {
    return { width, card: 'below', isTouch }
  }

  if (box.top >= roomForCardRem * rem) {
    return { width, card: 'above', isTouch }
  }

  return { width, card: widthRem < roomBesideRem ? 'below' : 'beside', isTouch }
}

function partUnder({ currentTarget, clientX }: PointerEvent<HTMLElement>, parts: ChartPart[]): ChartPart | undefined {
  const { left, width } = currentTarget.getBoundingClientRect()
  const x = (clientX - left) / width

  return parts.find((part) => x < part.to) ?? parts.at(-1)
}

function usePressOutside(isWaiting: boolean, onPress: () => void) {
  const element = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isWaiting) {
      return
    }

    function closeIfOutside({ target }: globalThis.PointerEvent) {
      if (target instanceof Node && !element.current?.contains(target)) {
        onPress()
      }
    }

    document.addEventListener('pointerdown', closeIfOutside)

    return () => document.removeEventListener('pointerdown', closeIfOutside)
  }, [isWaiting, onPress])

  return element
}

const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 }

// the days a pointer or the arrow keys are on
export function usePointedPart(parts: PartsByWidth, onPress: (part: ChartPart) => void) {
  const [pointed, setPointed] = useState<(Place & { key: number }) | null>(null)
  const shown = pointed ? parts[pointed.width] : []
  // by its key, as the parts are new ones whenever the line is
  const part = shown.find(({ key }) => key === pointed?.key) ?? null

  const keyBeforePress = useRef<number | null>(null)
  const clear = useCallback(() => setPointed(null), [])
  const element = usePressOutside(pointed !== null, clear)

  function pointAt(next: ChartPart | undefined, place: Place) {
    setPointed(next ? { key: next.key, ...place } : null)
  }

  function point(event: PointerEvent<HTMLElement>) {
    const place = placeOf(event.currentTarget, event.pointerType === 'touch')

    pointAt(partUnder(event, parts[place.width]), place)
  }

  function press(event: PointerEvent<HTMLElement>) {
    keyBeforePress.current = part?.key ?? null
    point(event)
  }

  // a finger can't rest on days to read their card, so its first tap shows it
  function pick() {
    if (part && (!pointed?.isTouch || keyBeforePress.current === part.key)) {
      onPress(part)
    }
  }

  // a finger leaves with every tap, and what it tapped stays up
  function leave({ pointerType }: PointerEvent<HTMLElement>) {
    if (pointerType !== 'touch') {
      clear()
    }
  }

  function pressKey(event: KeyboardEvent<HTMLElement>) {
    const step = steps[event.key]

    if (event.key === 'Escape') {
      clear()
    }

    if (event.key === 'Enter' && part) {
      onPress(part)
    }

    if (step === undefined) {
      return
    }

    event.preventDefault()

    const place = placeOf(event.currentTarget, false)
    const candidates = parts[place.width]
    const index = part ? candidates.indexOf(part) : candidates.length

    pointAt(candidates[Math.min(Math.max(index + step, 0), candidates.length - 1)], place)
  }

  // before anything is pointed at the slider stands on the newest days
  const steppable = parts[pointed?.width ?? 'wide']
  const newest = Math.max(steppable.length - 1, 0)

  return {
    part,
    place: { now: part ? steppable.indexOf(part) : newest, last: newest },
    element,
    cardPlace: pointed?.card ?? 'above',
    isTouch: pointed?.isTouch ?? false,
    handlers: {
      onPointerMove: point,
      onPointerDown: press,
      onPointerLeave: leave,
      onPointerCancel: clear,
      onBlur: clear,
      onKeyDown: pressKey,
      onClick: pick,
    },
  }
}

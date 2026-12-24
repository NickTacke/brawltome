import type { ReactNode, RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { readRootFontSizePx } from '../root-font-size'
import { hoverCard } from './player-styles'
import { CardHint } from './StatCells'

// w-64 on the card
const cardWidthRem = 16
const cardGapRem = 0.5
const cardShowDelayMs = 120
const cardHideDelayMs = 80
const roomNeededAboveTileRem = 13.125

type CardPosition = { left: number; top: number; isBelow: boolean }
type OpenCard<Item> = CardPosition & { item: Item }

function cardPosition(tile: DOMRect, container: DOMRect, rootFontSizePx: number): CardPosition {
  const cardWidthPx = cardWidthRem * rootFontSizePx
  const cardGapPx = cardGapRem * rootFontSizePx
  const centred = tile.left - container.left + tile.width / 2 - cardWidthPx / 2
  const left = Math.min(Math.max(centred, 0), Math.max(container.width - cardWidthPx, 0))
  const isBelow = tile.top < roomNeededAboveTileRem * rootFontSizePx
  const top = isBelow ? tile.bottom - container.top + cardGapPx : tile.top - container.top - cardGapPx

  return { left, top, isBelow }
}

// the container has to be positioned, the card is placed inside it
export function useHoverCard<Item>(containerRef: RefObject<HTMLDivElement | null>) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const [card, setCard] = useState<OpenCard<Item> | null>(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  function show(item: Item, tile: HTMLElement) {
    clearTimeout(timer.current)

    timer.current = setTimeout(() => {
      if (!containerRef.current) {
        return
      }

      const tileBox = tile.getBoundingClientRect()
      const containerBox = containerRef.current.getBoundingClientRect()

      setCard({ item, ...cardPosition(tileBox, containerBox, readRootFontSizePx()) })
    }, cardShowDelayMs)
  }

  function hide() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCard(null), cardHideDelayMs)
  }

  function dismiss() {
    clearTimeout(timer.current)
    setCard(null)
  }

  return { card, show, hide, dismiss }
}

type HoverCardProps = { position: CardPosition; hint: string | null; children: ReactNode }

export function HoverCard({ position: { left, top, isBelow }, hint, children }: HoverCardProps) {
  return (
    <div
      data-tile-card
      className={`pointer-events-none absolute z-40 w-64 ${hoverCard}`}
      style={{ left, top, transform: isBelow ? undefined : 'translateY(-100%)' }}
    >
      {children}
      {hint && <CardHint>{hint}</CardHint>}
    </div>
  )
}

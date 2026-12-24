import type { CSSProperties } from 'react'
import { formatGrouped, rankBanner, tierName, winPercent, winRateColour } from '../player-format'
import { hoverCard } from '../player-styles'
import type { ChartPoint } from '../rating-seasons'
import { CardHint, CardStat } from '../StatCells'
import { changeColour, signed } from './change-look'
import type { ChartPart } from './chart-parts'
import { partLabel } from './chart-parts'

// where the card fits: over the bars, beside them when the window ends above the graph, or under them on a phone
export type CardPlace = 'above' | 'beside' | 'below'

function PartNumbers({ part, rating }: { part: ChartPart; rating: number }) {
  const percent = winPercent(part.wins, part.games)

  return (
    <div className="mt-2.5 grid grid-cols-3 gap-2">
      <CardStat label="Elo">{formatGrouped(rating)}</CardStat>
      <CardStat label="Win rate">
        <span className={winRateColour(percent)}>{percent.toFixed(1)}%</span>
      </CardStat>
      <CardStat label="Change">
        <span className={changeColour(part.change)}>{signed(part.change)}</span>
      </CardStat>
    </div>
  )
}

const gap = '0.5rem'
const cardWidth = '16rem'

function percentOf(share: number): string {
  return `${share * 100}%`
}

function middleOf({ from, to }: ChartPart): number {
  return (from + to) / 2
}

function offsetAfter(share: number): string {
  return `min(${percentOf(share)} + ${gap}, 100% - ${cardWidth})`
}

// next to the bars it is about, on the side with more room
function besideBars(part: ChartPart): CSSProperties {
  return middleOf(part) < 0.5 ? { top: 0, left: offsetAfter(part.to) } : { top: 0, right: offsetAfter(1 - part.from) }
}

// centred on its bars, and never past an end of the graph
function overBars(part: ChartPart): CSSProperties {
  return { left: `min(max(0%, ${percentOf(middleOf(part))} - ${cardWidth} / 2), 100% - ${cardWidth})` }
}

function positionOf(part: ChartPart, place: CardPlace, depth: number): CSSProperties {
  if (place === 'beside') {
    return besideBars(part)
  }

  if (place === 'below') {
    return { ...overBars(part), top: `calc(100% + ${gap})` }
  }

  return { ...overBars(part), bottom: `calc(${100 - depth}% + ${gap})` }
}

// what the card shows, for a screen reader
export function partWords(part: ChartPart, last: ChartPoint): string {
  return `${partLabel(part)}, ${formatGrouped(last.rating)} Elo, ${signed(part.change)}, ${part.wins} won and ${part.games - part.wins} lost`
}

type PartCardProps = {
  part: ChartPart
  // the last reading of the part
  last: ChartPoint
  // how far down the graph its highest bar stands, in percent
  depth: number
  place: CardPlace
  hint: string | null
  // under a finger the card counts as the days it is about, and keeps the tap from what it covers
  isTouch: boolean
}

export function isOnPartCard(target: EventTarget): boolean {
  return target instanceof Element && target.closest('[data-part-card]') !== null
}

// what the days pointed at brought, in the look of a legend's card
export function PartCard({ part, last, depth, place, hint, isTouch }: PartCardProps) {
  return (
    <div
      data-part-card
      className={`absolute z-40 w-64 ${isTouch ? '' : 'pointer-events-none'} ${hoverCard}`}
      style={positionOf(part, place, depth)}
    >
      <div className="flex items-center gap-2.5">
        <img src={rankBanner(last.tier)} alt="" className="size-10 shrink-0 object-contain" />
        <div className="min-w-0">
          <div className="truncate font-bold text-strong">{partLabel(part)}</div>
          <div className="numeric text-xs text-soft">
            {tierName(last.tier)} · {part.wins}W {part.games - part.wins}L
          </div>
        </div>
      </div>
      <PartNumbers part={part} rating={last.rating} />
      {hint && <CardHint>{hint}</CardHint>}
    </div>
  )
}

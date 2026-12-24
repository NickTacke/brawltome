import type { UIEvent } from 'react'
import { useRef, useState } from 'react'
import { formatGrouped, rankBanner, tierName } from '../player-format'
import type { ChartLine } from './chart-lines'
import type { RatingScale } from './chart-scale'
import { barsOf, shapeOf } from './line-shape'
import { useRestingPoint } from './use-resting-point'

const miniBarCount = 18
const roomBelow = 0.25

// every season on one scale, so a better one also stands higher in the list
function scaleOfAll(lines: ChartLine[]): RatingScale {
  const ratings = lines.flatMap(({ points }) => points.map(({ rating }) => rating))
  const [lowest, highest] = [Math.min(...ratings), Math.max(...ratings)]

  return { low: lowest - Math.max(highest - lowest, 1) * roomBelow, high: highest }
}

function MiniBars({ line, scale }: { line: ChartLine; scale: RatingScale }) {
  const { low, high } = scale
  const bars = barsOf(shapeOf(line.points, scale), miniBarCount)

  return (
    <span className="flex h-9 min-w-0 flex-1 items-end gap-px" aria-hidden="true">
      {bars.map(({ index, rating, colour }) => (
        <span
          key={index}
          className="min-w-0 flex-1 rounded-t-[1px] @max-[50rem]:odd:hidden"
          style={{
            height: `${((rating - low) / Math.max(high - low, 1)) * 100}%`,
            backgroundColor: `color-mix(in oklab, ${colour} 55%, var(--color-ink))`,
          }}
        />
      ))}
    </span>
  )
}

type SeasonRowProps = {
  line: ChartLine
  scale: RatingScale
  isSelected: boolean
  isBest: boolean
  onSelect: () => void
  onPoint: () => void
}

function SeasonRow({ line, scale, isSelected, isBest, onSelect, onPoint }: SeasonRowProps) {
  const { title, totals } = line

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      onPointerEnter={({ pointerType }) => pointerType === 'mouse' && onPoint()}
      className={`flex h-14 w-full items-center gap-3 rounded-md px-2 text-left transition-colors ${isSelected ? 'bg-raised' : 'hover:bg-raised/50'}`}
    >
      <img src={rankBanner(totals.tier)} alt={tierName(totals.tier)} className="h-11 w-8 shrink-0 object-contain" />
      <span className="numeric w-24 shrink-0">
        <span className="block text-xs font-semibold whitespace-nowrap text-soft">
          {title}
          {isBest && <span className="text-strong"> · Best</span>}
        </span>
        <span className="block text-lg leading-6 font-bold tracking-tight text-strong">
          {formatGrouped(totals.peak)}
          <span className="ml-1.5 text-xs font-semibold tracking-normal text-soft">peak</span>
        </span>
      </span>
      <MiniBars line={line} scale={scale} />
    </button>
  )
}

type SeasonListProps = {
  lines: ChartLine[]
  selected: ChartLine
  onSelect: (id: string) => void
  // the one the mouse rests on, null when it leaves
  onPoint: (id: string | null) => void
}

// how many rows stand beside the graph. the button to the older ones takes the last
const rowsInView = 5
const rowHeightRem = 3.5

// as tall as the graph beside it, and past that it scrolls
export function SeasonList({ lines, selected, onSelect, onPoint }: SeasonListProps) {
  const listElement = useRef<HTMLUListElement>(null)
  const [olderCount, setOlderCount] = useState(lines.length > rowsInView ? lines.length - rowsInView + 1 : 0)
  const point = useRestingPoint(onPoint)
  const scale = scaleOfAll(lines)
  const best = lines.reduce((highest, line) => (line.totals.peak > highest.totals.peak ? line : highest))

  function followScroll({ currentTarget }: UIEvent<HTMLElement>) {
    const { scrollTop, clientHeight, scrollHeight } = currentTarget

    setOlderCount(Math.round(((scrollHeight - scrollTop - clientHeight) / scrollHeight) * lines.length))
  }

  function scrollOn() {
    const list = listElement.current

    list?.scrollBy({ top: list.clientHeight, behavior: 'smooth' })
  }

  return (
    // next to a graph it is as tall as that, and next to a single reading as tall as its rows
    <div
      className="relative w-72 shrink-0 @max-[50rem]:w-52 @max-[36rem]:hidden"
      style={{ minHeight: `${Math.min(lines.length, rowsInView) * rowHeightRem}rem` }}
    >
      <div className="absolute inset-0 flex flex-col">
        <ul
          ref={listElement}
          aria-label="Seasons"
          onScroll={followScroll}
          onPointerLeave={() => point(null)}
          className="min-h-0 flex-1 overflow-y-auto [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]"
        >
          {lines.map((line) => (
            <li key={line.id}>
              <SeasonRow
                line={line}
                scale={scale}
                isSelected={line === selected}
                isBest={line === best}
                onSelect={() => onSelect(line.id)}
                onPoint={() => point(line.id)}
              />
            </li>
          ))}
        </ul>
        {olderCount > 0 && (
          <button
            type="button"
            onClick={scrollOn}
            className="h-14 shrink-0 text-xs font-semibold text-soft transition-colors hover:text-strong"
          >
            {olderCount} older {olderCount === 1 ? 'season' : 'seasons'}
          </button>
        )}
      </div>
    </div>
  )
}

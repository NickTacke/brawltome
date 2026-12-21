import { formatGrouped } from '../player/player-format'
import type { LadderBar } from './ladder'
import { chartStartRating, ratingPerBar, tierAt, topPlace } from './ladder'

const labelFlipsAt = 0.7
// share of the width a label needs to its right
const topLabelRoom = 0.85

type MarkerProps = { position: number; rating: number; place: string }

function RatingMarker({ position, rating, place }: MarkerProps) {
  const tier = tierAt(rating)

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 z-10 w-px bg-strong/80"
      style={{ left: `${position * 100}%` }}
    >
      <div
        className={`numeric absolute top-0 whitespace-nowrap ${position > labelFlipsAt ? 'right-3 text-right' : 'left-3'}`}
      >
        <div className="text-3xl leading-none max-sm:text-2xl max-sm:leading-none font-bold tracking-tight text-strong">
          {place}
        </div>
        <div className="mt-1.5 text-sm leading-none text-soft">
          {formatGrouped(rating)} Elo, <span style={{ color: tier.colour }}>{tier.name}</span>
        </div>
      </div>
    </div>
  )
}

type TopPlaceMarkerProps = { position: number; bars: LadderBar[]; highest: number; ratingPosition: number }

function TopPlaceMarker({ position, bars, highest, ratingPosition }: TopPlaceMarkerProps) {
  const distance = position - ratingPosition
  const isLabelLeft = position > topLabelRoom && !(distance >= 0 && distance < 1 - topLabelRoom)

  // tall enough for the label to clear the bars around it
  const nearbyBars = bars.filter((_, index) => Math.abs(index / bars.length - position) < 1 - topLabelRoom)
  const tallestNearby = Math.max(...nearbyBars.map(({ players }) => players), 0) / highest

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 w-px bg-soft/60"
      style={{ left: `${position * 100}%`, height: `calc(${tallestNearby} * var(--chart-height) + 1.75rem)` }}
    >
      <span
        className={`numeric absolute top-0 text-xs leading-none whitespace-nowrap text-soft ${isLabelLeft ? 'right-2' : 'left-2'}`}
      >
        Top {topPlace}
      </span>
    </div>
  )
}

type BarsProps = {
  bars: LadderBar[]
  highest: number
  isBright: (bar: LadderBar) => boolean
  onPick: (rating: number) => void
  onPreview: (rating: number) => void
}

// for the mouse only, the box above takes any rating from a keyboard
function Bars({ bars, highest, isBright, onPick, onPreview }: BarsProps) {
  return (
    <div aria-hidden="true" className="flex h-(--chart-height) items-end gap-0.5 max-sm:gap-px">
      {bars.map((bar) => (
        <button
          key={bar.rating}
          type="button"
          tabIndex={-1}
          data-rating={bar.rating}
          onMouseEnter={() => onPreview(bar.rating)}
          onClick={(event) => {
            // focus has no place among bars that are hidden from screen readers
            event.currentTarget.blur()
            onPick(bar.rating)
          }}
          className="flex h-full min-w-0 flex-1 items-end"
        >
          <span
            className={`w-full rounded-t-[0.125rem] transition-[height,opacity] duration-200 ease-out ${isBright(bar) ? '' : 'opacity-45'}`}
            style={{ height: `${Math.max(1, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
          />
        </button>
      ))}
    </div>
  )
}

type LadderChartProps = {
  bars: LadderBar[]
  rating: number
  // stays marked while another rating is previewed
  ownRating: number
  place: string
  isFromTop: boolean
  topRating: number | null
  onPick: (rating: number) => void
  onPreview: (rating: number | null) => void
}

export function LadderChart({
  bars,
  rating,
  ownRating,
  place,
  isFromTop,
  topRating,
  onPick,
  onPreview,
}: LadderChartProps) {
  const highest = Math.max(...bars.map(({ players }) => players), 1)

  // the bright bars are the players the headline counts
  const isCounted = (bar: LadderBar) => (isFromTop ? bar.rating >= rating : bar.rating < rating)

  const ownBar = bars.findLast((bar) => bar.rating <= rating) ?? bars[0]

  const positionOf = (elo: number) => Math.min(Math.max((elo - chartStartRating) / (bars.length * ratingPerBar), 0), 1)

  return (
    <div
      className="relative pt-16 [--chart-height:11rem] max-sm:[--chart-height:10rem]"
      onMouseLeave={() => onPreview(null)}
    >
      {ownRating !== rating && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 bottom-0 z-10 w-px bg-strong/35"
          style={{ left: `${positionOf(ownRating) * 100}%` }}
        />
      )}
      <RatingMarker position={positionOf(rating)} rating={rating} place={place} />
      {topRating !== null && (
        <TopPlaceMarker
          position={positionOf(topRating)}
          bars={bars}
          highest={highest}
          ratingPosition={positionOf(rating)}
        />
      )}
      <Bars
        bars={bars}
        highest={highest}
        isBright={(bar) => isCounted(bar) || bar === ownBar}
        onPick={onPick}
        onPreview={onPreview}
      />
    </div>
  )
}

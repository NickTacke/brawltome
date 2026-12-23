import { formatDayAndMonth } from '../../lib'
import { formatGrouped, tierColour, tierName } from './player-format'
import type { ChartPoint } from './rating-seasons'

function twoDigits(value: number): string {
  return String(value).padStart(2, '0')
}

// utc like every date on the page, so the server and the browser say the same
function dayAndTime(time: number): string {
  const date = new Date(time)

  return `${formatDayAndMonth(time)}, ${twoDigits(date.getUTCHours())}:${twoDigits(date.getUTCMinutes())} UTC`
}

export function RatingChange({ change }: { change: number }) {
  if (change === 0) {
    return null
  }

  return (
    <span className={change > 0 ? 'text-record-win' : 'text-record-loss'}>
      {change > 0 ? '+' : '−'}
      {formatGrouped(Math.abs(change))}
    </span>
  )
}

function SincePrevious({ point, previous }: { point: ChartPoint; previous: ChartPoint | undefined }) {
  const games = previous ? point.games - previous.games : 0

  if (!previous || games <= 0) {
    return <>{formatGrouped(point.games)} games</>
  }

  const wins = point.wins - previous.wins

  return (
    <>
      {wins}W {games - wins}L since {dayAndTime(previous.time).replace(' UTC', '')}
    </>
  )
}

const glide = 'transition-transform ease-out motion-reduce:transition-none'

type ChartReadoutProps = {
  point: ChartPoint
  previous: ChartPoint | undefined
  // both from 0 to 100
  x: number
  y: number
  isShown: boolean
  // the first one stands where the pointer came in, the ones after glide there
  isGliding: boolean
  isTooltipOnLeft: boolean
}

export function ChartReadout({ point, previous, x, y, isShown, isGliding, isTooltipOnLeft }: ChartReadoutProps) {
  const visibility = isShown ? 'opacity-100 duration-100' : 'opacity-0 duration-150'

  return (
    <div
      className={`pointer-events-none absolute inset-0 transition-opacity motion-reduce:transition-none ${visibility}`}
    >
      <div
        className={`absolute inset-0 ${isGliding ? `${glide} duration-[120ms]` : ''}`}
        style={{ transform: `translateX(${x}%)` }}
      >
        <div className="absolute inset-y-0 w-px bg-soft/40" />
      </div>
      <div
        className={`absolute inset-0 ${isGliding ? `${glide} duration-[120ms]` : ''}`}
        style={{ transform: `translate(${x}%, ${y}%)` }}
      >
        <div
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-ink"
          style={{ backgroundColor: tierColour(point.tier) }}
        />
      </div>
      <div
        className={`absolute inset-0 ${isGliding ? `${glide} duration-[160ms]` : ''}`}
        style={{ transform: `translateX(${x}%)` }}
      >
        <div
          className={`absolute top-1 w-max rounded-control bg-ink px-2.5 py-1.5 ring-1 ring-line ${isGliding ? `${glide} duration-200` : ''} ${isTooltipOnLeft ? '-translate-x-[calc(100%+0.75rem)]' : 'translate-x-3'}`}
        >
          <div className="numeric text-sm font-semibold text-strong">
            {formatGrouped(point.rating)} <RatingChange change={previous ? point.rating - previous.rating : 0} />
          </div>
          <div className="numeric text-xs text-soft">
            <SincePrevious point={point} previous={previous} />
          </div>
          <div className="numeric mt-0.5 text-xs text-soft/80">
            {tierName(point.tier)} · {dayAndTime(point.time)}
          </div>
        </div>
      </div>
    </div>
  )
}

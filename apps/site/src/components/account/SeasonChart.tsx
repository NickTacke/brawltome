import type { MouseEvent } from 'react'
import { useRef, useState } from 'react'
import { formatDayAndMonth } from '../../lib'
import { ratingAxisTicks } from '../player/chart-geometry'
import { formatGrouped, rankBanner, ratingBands } from '../player/player-format'
import { playerLabel } from './account-model'
import { plotInsetStyle } from './account-styles'
import { SeasonEndMarks } from './SeasonEndMarks'
import type { DrawnLine, LineWeight } from './SeasonLines'
import { SeasonLines } from './SeasonLines'
import type { ChartDomain, ChartPlayer } from './season-chart'
import { chartDomain, dayTicks, ratingAt } from './season-chart'
import { usePlotHeightRem } from './use-plot-height'

const mostDayLabels = 7

type Scale = { xPercent: (time: number) => number; yPercent: (rating: number) => number }

function scaleFor({ start, end, low, high }: ChartDomain): Scale {
  return {
    xPercent: (time) => (end === start ? 0 : ((time - start) / (end - start)) * 100),
    yPercent: (rating) => 100 - ((rating - low) / (high - low)) * 100,
  }
}

const bannerRoomRem = 1.25

// the tier lines carry the game's own banner in the axis, where no line of a player runs
type GuidesProps = { domain: ChartDomain; yPercent: Scale['yPercent']; plotHeightRem: number | null }

function Guides({ domain, yPercent, plotHeightRem }: GuidesProps) {
  const nearTierPercent = plotHeightRem === null ? 5 : (bannerRoomRem / plotHeightRem) * 100
  const isInside = (rating: number) => yPercent(rating) > 4 && yPercent(rating) < 96
  const tiers = ratingBands.filter(({ rating }) => isInside(rating))

  const isNearTier = (tick: number) =>
    tiers.some(({ rating }) => Math.abs(yPercent(rating) - yPercent(tick)) < nearTierPercent)

  const ticks = ratingAxisTicks(domain.low, domain.high).filter((tick) => isInside(tick) && !isNearTier(tick))

  return (
    <>
      {ticks.map((tick) => (
        <div
          key={tick}
          className="pointer-events-none absolute inset-x-0 border-t border-line/20"
          style={{ top: `${yPercent(tick)}%` }}
        >
          <span className="absolute -top-1.5 -left-12 w-10 text-right numeric text-[0.6875rem] leading-none text-soft/60">
            {formatGrouped(tick)}
          </span>
        </div>
      ))}
      {tiers.map(({ name, rating, colour }) => (
        <div
          key={name}
          className="pointer-events-none absolute inset-x-0 border-t border-dashed"
          style={{ top: `${yPercent(rating)}%`, borderColor: `${colour}66` }}
        >
          <img src={rankBanner(name)} alt={name} className="absolute -top-3.5 -left-8 h-7 w-6 object-contain" />
        </div>
      ))}
    </>
  )
}

type Readout = { player: ChartPlayer; time: number; rating: number }

function ReadoutMark({ readout, xPercent, yPercent }: Scale & { readout: Readout }) {
  const x = xPercent(readout.time)

  return (
    <div className="pointer-events-none absolute inset-y-0" style={{ left: `${x}%` }}>
      <div className="absolute inset-y-0 w-px bg-soft/40" />
      <div
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-ink"
        style={{ top: `${yPercent(readout.rating)}%`, backgroundColor: readout.player.line.colour }}
      />
      <div
        className={`absolute top-1 w-max rounded-control bg-ink px-2.5 py-1.5 text-sm ring-1 ring-line ${x > 72 ? 'right-3' : 'left-3'}`}
      >
        <div className="font-semibold text-strong">{playerLabel(readout.player)}</div>
        <div className="numeric text-xs text-soft">
          <span className="font-semibold text-strong">{formatGrouped(Math.round(readout.rating))}</span> ·{' '}
          {formatDayAndMonth(readout.time)}
        </div>
      </div>
    </div>
  )
}

function weightOf(player: ChartPlayer, ownId: number | null, highlightedId: number | null): LineWeight {
  if (player.brawlhallaId === highlightedId) {
    return player.brawlhallaId === ownId ? 'own' : 'lifted'
  }

  if (highlightedId !== null) {
    return 'dimmed'
  }

  return player.brawlhallaId === ownId ? 'own' : 'plain'
}

// the player whose line passes closest under the pointer
function nearestReadout(players: ChartPlayer[], time: number, rating: number): Readout | null {
  let nearest: Readout | null = null

  for (const player of players) {
    const playerRating = ratingAt(player.seasonRatings, time)

    if (playerRating !== null && (!nearest || Math.abs(playerRating - rating) < Math.abs(nearest.rating - rating))) {
      nearest = { player, time, rating: playerRating }
    }
  }

  return nearest
}

type SeasonChartProps = {
  players: ChartPlayer[]
  ownId: number | null
  highlightedId: number | null
  onHighlight: (brawlhallaId: number | null) => void
}

function Plot({ players, ownId, highlightedId, onHighlight, domain }: SeasonChartProps & { domain: ChartDomain }) {
  const plotRef = useRef<HTMLDivElement>(null)
  const plotHeightRem = usePlotHeightRem(plotRef)
  const [readout, setReadout] = useState<Readout | null>(null)
  const scale = scaleFor(domain)

  const lines: DrawnLine[] = players.map((player) => ({
    player,
    weight: weightOf(player, ownId, highlightedId),
    coordinates: player.seasonRatings.map(({ time, rating }) => ({
      x: scale.xPercent(time),
      y: scale.yPercent(rating),
    })),
  }))

  function readNearestLine(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect()
    const time = domain.start + ((event.clientX - box.left) / box.width) * (domain.end - domain.start)
    const rating = domain.high - ((event.clientY - box.top) / box.height) * (domain.high - domain.low)
    const nearest = nearestReadout(players, time, rating)

    setReadout(nearest)
    onHighlight(nearest?.player.brawlhallaId ?? null)
  }

  function endReadout() {
    setReadout(null)
    onHighlight(null)
  }

  return (
    <div className={`relative min-h-0 flex-1 border-b border-line/70 ${plotInsetStyle}`}>
      {/* a pointer-only readout, the list beside the chart carries the same numbers */}
      <div ref={plotRef} className="absolute inset-0" onMouseMove={readNearestLine} onMouseLeave={endReadout}>
        <Guides domain={domain} yPercent={scale.yPercent} plotHeightRem={plotHeightRem} />
        <SeasonLines lines={lines} />
        {readout && <ReadoutMark readout={readout} {...scale} />}
      </div>
      <SeasonEndMarks lines={lines} plotHeightRem={plotHeightRem} onHighlight={onHighlight} />
    </div>
  )
}

// this season's elo of the visitor and everyone they follow, on one scale
export function SeasonChart(props: SeasonChartProps) {
  const drawn = props.players.filter(({ seasonRatings }) => seasonRatings.length > 1)
  const domain = chartDomain(drawn)

  if (!domain) {
    return (
      <div className={`flex flex-1 items-center justify-center border-b border-line/70 text-soft ${plotInsetStyle}`}>
        No ranked games this season yet
      </div>
    )
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <Plot {...props} players={drawn} domain={domain} />
      <div className={`relative mt-1.5 h-4 numeric text-xs text-soft ${plotInsetStyle}`}>
        {dayTicks(domain.start, domain.end, mostDayLabels).map((time) => (
          <span
            key={time}
            className="absolute -translate-x-1/2 whitespace-nowrap max-sm:even:hidden"
            style={{ left: `${scaleFor(domain).xPercent(time)}%` }}
          >
            {formatDayAndMonth(time)}
          </span>
        ))}
      </div>
    </div>
  )
}

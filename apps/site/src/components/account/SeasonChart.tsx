import type { MouseEvent } from 'react'
import { useRef, useState } from 'react'
import { formatDayAndMonth } from '../../lib'
import { axisDates, ratingAxisTicks } from '../player/chart-geometry'
import { formatGrouped, ratingBands, tierColour } from '../player/player-format'
import { playerLabel } from './account-model'
import { plotInsetStyle } from './account-styles'
import { SeasonEndMarks } from './SeasonEndMarks'
import type { DrawnLine, LineWeight } from './SeasonLines'
import { SeasonLines } from './SeasonLines'
import type { ChartDomain, ChartPlayer } from './season-chart'
import { chartDomain, ratingAt } from './season-chart'
import { usePlotHeightRem } from './use-plot-height'

type Scale = { xPercent: (time: number) => number; yPercent: (rating: number) => number }

function scaleFor({ start, end, low, high }: ChartDomain): Scale {
  return {
    xPercent: (time) => (end === start ? 0 : ((time - start) / (end - start)) * 100),
    yPercent: (rating) => 100 - ((rating - low) / (high - low)) * 100,
  }
}

function Guides({ domain, yPercent }: { domain: ChartDomain; yPercent: Scale['yPercent'] }) {
  const tiers = ratingBands.filter(({ rating }) => rating > domain.low && rating < domain.high)
  const ticks = ratingAxisTicks(domain.low, domain.high).filter((tick) => yPercent(tick) > 4 && yPercent(tick) < 96)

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
          style={{ top: `${yPercent(rating)}%`, borderColor: `${colour}55` }}
        >
          <span className="absolute top-1 left-0 text-[0.6875rem] leading-none font-bold text-soft">{name}</span>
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
        style={{ top: `${yPercent(readout.rating)}%`, backgroundColor: tierColour(readout.player.tier) }}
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
        <Guides domain={domain} yPercent={scale.yPercent} />
        <SeasonLines lines={lines} />
        {readout && <ReadoutMark readout={readout} {...scale} />}
      </div>
      <SeasonEndMarks lines={lines} ownId={ownId} plotHeightRem={plotHeightRem} onHighlight={onHighlight} />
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
      <div className={`mt-1.5 flex justify-between numeric text-xs text-soft ${plotInsetStyle}`}>
        {axisDates(domain.start, domain.end).map((time) => (
          <span key={time}>{formatDayAndMonth(time)}</span>
        ))}
      </div>
    </div>
  )
}

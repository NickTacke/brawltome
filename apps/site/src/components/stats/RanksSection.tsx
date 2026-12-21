import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import type { LadderBar, LadderTier } from './ladder'
import {
  chartStartRating,
  ladderBars,
  ladderOf,
  ladderTiers,
  playersFrom,
  ratingOfPlace,
  ratingPerBar,
  roundedShare,
  sum,
  tierAt,
} from './ladder'
import { Choices, StatsSection } from './StatsSection'
import type { LadderMode, RegionChoice } from './stats-data'

const startRating = 1500
const fewestForWinRate = 20
const topPlace = 100
const fewestForChart = 100
const labelFlipsAt = 0.7

const modeOptions = [
  { value: '1v1', label: '1v1' },
  { value: '2v2', label: '2v2' },
  { value: 'solo', label: 'Solo queue' },
] as const

type RatingProps = { rating: number; onPick: (rating: number) => void }

function RatingInput({ rating, onPick }: RatingProps) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-soft">
      Your Elo:
      <input
        type="number"
        inputMode="numeric"
        value={rating}
        onFocus={(event) => event.target.select()}
        onChange={(event) => onPick(Number(event.target.value))}
        className="numeric h-9 w-[4.5rem] rounded-control border border-line bg-transparent text-center text-base font-bold text-strong [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
    </label>
  )
}

type MarkerProps = { position: number; rating: number; share: number }

function RatingMarker({ position, rating, share }: MarkerProps) {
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
        <div className="text-3xl leading-none font-bold tracking-tight text-strong">
          {share > 0 ? `Top ${roundedShare(share)}` : 'Above everyone'}
        </div>
        <div className="mt-1.5 text-sm leading-none text-soft">
          {formatGrouped(rating)} Elo, <span style={{ color: tier.colour }}>{tier.name}</span>
        </div>
      </div>
    </div>
  )
}

function TopPlaceMarker({ position }: { position: number }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0 h-10 w-px bg-soft/60"
      style={{ left: `${position * 100}%` }}
    >
      <span
        className={`numeric absolute top-0 text-xs leading-none whitespace-nowrap text-soft ${position > labelFlipsAt ? 'right-2' : 'left-2'}`}
      >
        Top {topPlace}
      </span>
    </div>
  )
}

type SpreadProps = RatingProps & {
  bars: LadderBar[]
  share: number
  topRating: number | null
  onPreview: (rating: number | null) => void
}

function Spread({ bars, rating, share, topRating, onPick, onPreview }: SpreadProps) {
  const highest = Math.max(...bars.map(({ players }) => players), 1)
  const positionOf = (elo: number) => Math.min(Math.max((elo - chartStartRating) / (bars.length * ratingPerBar), 0), 1)

  return (
    <div className="relative pt-16" onMouseLeave={() => onPreview(null)}>
      <RatingMarker position={positionOf(rating)} rating={rating} share={share} />
      {topRating !== null && <TopPlaceMarker position={positionOf(topRating)} />}
      <div className="flex h-48 items-end gap-0.5 max-sm:h-40 max-sm:gap-px">
        {bars.map((bar) => (
          <button
            key={bar.rating}
            type="button"
            tabIndex={-1}
            aria-label={`${bar.rating} Elo`}
            onMouseEnter={() => onPreview(bar.rating)}
            onClick={() => onPick(bar.rating)}
            className="flex h-full min-w-0 flex-1 items-end"
          >
            <span
              className={`w-full rounded-t-[0.125rem] transition-[height,opacity] duration-200 ease-out ${bar.rating >= rating ? '' : 'opacity-35'}`}
              style={{ height: `${Math.max(1, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
            />
          </button>
        ))}
      </div>
    </div>
  )
}

function Tiers({ tiers, total }: { tiers: LadderTier[]; total: number }) {
  // on wide screens every tier sits under its own bars
  const tierWidths = tiers.map(({ from, to }) => `minmax(0,${to - Math.max(from, chartStartRating)}fr)`).join(' ')

  return (
    <div
      className="grid grid-cols-3 gap-y-4 border-t border-line pt-3 lg:grid-cols-(--tier-widths)"
      style={{ '--tier-widths': tierWidths }}
    >
      {tiers.map((tier) => (
        <div key={tier.name} className="numeric flex min-w-0 items-center gap-2.5 text-xs text-soft">
          <img src={`/images/banners/${tier.name}.png`} alt="" className="h-14 w-10 shrink-0 object-contain" />
          <div className="min-w-0 leading-snug">
            <div className="font-bold" style={{ color: tier.colour }}>
              {tier.name}
            </div>
            <div className="text-lg leading-tight font-bold text-strong">{roundedShare(tier.players / total)}</div>
            <div className="whitespace-nowrap">
              {tier.players < fewestForWinRate ? '–' : `${Math.round(tier.winRate * 100)}% wins`}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function RanksSection({ region }: { region: RegionChoice }) {
  const [mode, setMode] = useState<LadderMode>('1v1')
  const [picked, setPicked] = useState(startRating)
  const [previewed, setPreviewed] = useState<number | null>(null)
  const ladder = ladderOf(mode, region)
  const total = sum(ladder.players)
  const shareAt = (rating: number) => playersFrom(ladder, rating) / total
  const marked = previewed ?? picked

  const controls = (
    <>
      <RatingInput rating={picked} onPick={setPicked} />
      <Choices label="Bracket" value={mode} options={modeOptions} onChange={setMode} />
    </>
  )

  const note = `${formatGrouped(total)} ${mode === '2v2' ? 'teams' : 'players'}`

  if (total < fewestForChart) {
    return (
      <StatsSection id="ranks" title="Ranks" note={note} controls={controls}>
        <p className="py-10 text-soft">Too few from {regionOption(region)?.label} yet for a chart.</p>
      </StatsSection>
    )
  }

  return (
    <StatsSection id="ranks" title="Ranks" note={note} controls={controls}>
      <Spread
        bars={ladderBars(ladder)}
        rating={marked}
        share={shareAt(marked)}
        topRating={ratingOfPlace(ladder, topPlace)}
        onPick={setPicked}
        onPreview={setPreviewed}
      />
      <Tiers tiers={ladderTiers(ladder)} total={total} />
    </StatsSection>
  )
}

import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import type { LadderBar, LadderMode, LadderTier } from './ladder'
import {
  chartStartRating,
  countsFromTop,
  hasTopPlace,
  ladderBars,
  ladderOf,
  ladderTiers,
  lowestRating,
  placeText,
  playersFrom,
  ratingOfPlace,
  ratingPerBar,
  roundedShare,
  sum,
  tierAt,
  topPlace,
} from './ladder'
import { Choices, StatsSection } from './StatsSection'
import type { Ladders, RegionChoice } from './stats-regions'

const startRating = 1600
const fewestForWinRate = 20
const fewestForChart = 100
// the ladder only lists those past their first games
const fewestGames = 10
const labelFlipsAt = 0.7
// share of the width a label needs to its right
const topLabelRoom = 0.85
const highestTypedRating = 3000

const modeOptions = [
  { value: '1v1', label: '1v1' },
  { value: '2v2', label: '2v2' },
  { value: 'solo2v2', label: 'Solo 2v2' },
] as const

type RatingProps = { rating: number; onPick: (rating: number) => void }

function RatingInput({ rating, onPick }: RatingProps) {
  // what is being typed, until it is a rating someone can have
  const [draft, setDraft] = useState<string | null>(null)

  function type(value: string) {
    const digits = value.replaceAll(/\D/g, '').slice(0, 4)
    const typed = Math.min(Number(digits), highestTypedRating)

    setDraft(digits && String(typed))

    // a first digit or two is still on its way to a rating
    if (typed >= lowestRating) {
      onPick(typed)
    }
  }

  function finish() {
    if (draft) {
      onPick(Math.max(Number(draft), lowestRating))
    }

    setDraft(null)
  }

  return (
    <label className="flex items-center gap-2.5 text-sm text-soft">
      Your Elo:
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? rating}
        placeholder={String(rating)}
        onFocus={(event) => event.target.select()}
        onChange={(event) => type(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        className="numeric h-9 w-[4.5rem] rounded-control border border-line bg-transparent text-center text-base font-bold text-strong focus:border-primary focus:outline-none"
      />
    </label>
  )
}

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

type SpreadProps = RatingProps & {
  bars: LadderBar[]
  // stays marked while another rating is previewed
  ownRating: number
  place: string
  isFromTop: boolean
  topRating: number | null
  onPreview: (rating: number | null) => void
}

function Spread({ bars, rating, ownRating, place, isFromTop, topRating, onPick, onPreview }: SpreadProps) {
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
      <div className="flex h-(--chart-height) items-end gap-0.5 max-sm:gap-px">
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
              className={`w-full rounded-t-[0.125rem] transition-[height,opacity] duration-200 ease-out ${isCounted(bar) || bar === ownBar ? '' : 'opacity-45'}`}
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
        <div key={tier.name} className="numeric flex min-w-0 items-center gap-2.5 text-xs text-soft max-sm:gap-2">
          <img
            src={`/images/banners/${tier.name}.png`}
            alt=""
            className="h-14 w-10 shrink-0 object-contain max-sm:h-10 max-sm:w-7"
          />
          <div className="min-w-0 leading-snug">
            <div className="font-bold" style={{ color: tier.colour }}>
              {tier.name}
              {tier.from > lowestRating && (
                <span className="ml-1.5 font-normal text-soft max-sm:hidden">{tier.from}+</span>
              )}
            </div>
            <div className="text-lg leading-tight font-bold text-strong">{roundedShare(tier.players / total)}</div>
            <div className="min-h-[1lh] whitespace-nowrap">
              {tier.players < fewestForWinRate ? '' : `${Math.round(tier.winRate * 100)}% win rate`}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export function RanksSection({ ladders, region }: { ladders: Ladders; region: RegionChoice }) {
  const [mode, setMode] = useState<LadderMode>('1v1')
  const [picked, setPicked] = useState(startRating)
  const [previewed, setPreviewed] = useState<number | null>(null)
  const ladder = ladderOf(ladders, mode, region)
  const total = sum(ladder.players)
  const marked = previewed ?? picked
  const noun = mode === '2v2' ? 'teams' : 'players'
  const placeAt = (rating: number) => placeText(playersFrom(ladder, rating), total, noun)

  const controls = (
    <>
      <RatingInput rating={picked} onPick={setPicked} />
      <Choices label="Bracket" value={mode} options={modeOptions} onChange={setMode} />
    </>
  )

  const note = `${formatGrouped(total)} ${noun} with ${fewestGames}+ games`

  if (total < fewestForChart) {
    return (
      <StatsSection id="ranks" title="Ranks" note={note} controls={controls}>
        <p className="py-10 text-soft">Too few from {regionOption(region)?.label} yet for a chart.</p>
      </StatsSection>
    )
  }

  return (
    <StatsSection id="ranks" title="Ranks" note={note} controls={controls}>
      <output className="sr-only">
        {placeAt(picked)} at {picked} Elo, {tierAt(picked).name}
      </output>
      <Spread
        bars={ladderBars(ladder)}
        rating={marked}
        ownRating={picked}
        place={placeAt(marked)}
        isFromTop={countsFromTop(playersFrom(ladder, marked) / total)}
        topRating={hasTopPlace(total) ? ratingOfPlace(ladder, topPlace) : null}
        onPick={setPicked}
        onPreview={setPreviewed}
      />
      <Tiers tiers={ladderTiers(ladder)} total={total} />
    </StatsSection>
  )
}

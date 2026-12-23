import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import { regionOption } from '../regions'
import { LadderChart } from './LadderChart'
import type { LadderMode, LadderTier } from './ladder'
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
  roundedShare,
  sum,
  tierAt,
  topPlace,
  typedRating,
} from './ladder'
import { Choices, StatsSection } from './StatsSection'
import type { Ladders, RegionChoice } from './stats-regions'

const startRating = 1600
const fewestForWinRate = 20
const fewestForChart = 100
// the ladder only lists those past their first games
const fewestGames = 10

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
    const typed = typedRating(value)

    setDraft(typed.draft)

    if (typed.rating !== null) {
      onPick(typed.rating)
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

// phones have no room for the longer words beside a banner
function TierWinRate({ winRate }: { winRate: number }) {
  return (
    <>
      {Math.round(winRate * 100)}% <span className="sm:hidden">won</span>
      <span className="max-sm:hidden">win rate</span>
    </>
  )
}

function Tiers({ tiers, total }: { tiers: LadderTier[]; total: number }) {
  // on wide screens every tier sits under its own bars
  const tierWidths = tiers.map(({ from, to }) => `minmax(0,${to - Math.max(from, chartStartRating)}fr)`).join(' ')

  return (
    <div
      className="grid grid-cols-3 gap-y-4 border-t border-line pt-3 xl:grid-cols-(--tier-widths)"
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
              {tier.players >= fewestForWinRate && <TierWinRate winRate={tier.winRate} />}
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
        <p className="py-10 text-soft">
          Too few {noun}
          {region !== 'all' && <span>{` from ${regionOption(region)?.label}`}</span>} this season yet for a chart.
        </p>
      </StatsSection>
    )
  }

  return (
    <StatsSection id="ranks" title="Ranks" note={note} controls={controls}>
      <output className="sr-only">
        {placeAt(picked)} at {picked} Elo, {tierAt(picked).name}
      </output>
      <LadderChart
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

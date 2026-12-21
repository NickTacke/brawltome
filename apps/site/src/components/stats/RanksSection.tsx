import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import type { LadderBar, LadderTier } from './ladder'
import {
  ladderBars,
  ladderOf,
  ladderTiers,
  lowestRating,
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

const modeOptions = [
  { value: '1v1', label: '1v1' },
  { value: '2v2', label: '2v2' },
  { value: 'solo', label: 'Solo queue' },
] as const

type RatingProps = { rating: number; onPick: (rating: number) => void }

function RatingInput({ rating, onPick }: RatingProps) {
  const tier = tierAt(rating)

  return (
    <label className="mt-2 flex items-center gap-2 text-sm text-soft">
      at
      <input
        type="number"
        inputMode="numeric"
        aria-label="Your Elo"
        value={rating}
        onFocus={(event) => event.target.select()}
        onChange={(event) => onPick(Number(event.target.value))}
        className="numeric h-8 w-[4.5rem] rounded-control border border-line bg-transparent text-center text-base font-bold text-strong [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      Elo, <span style={{ color: tier.colour }}>{tier.name}</span>
    </label>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between py-1.5">
      <dt className="text-soft">{label}</dt>
      <dd className="numeric font-bold text-strong">{value}</dd>
    </div>
  )
}

type SpreadProps = RatingProps & { bars: LadderBar[]; share: number; onPreview: (rating: number | null) => void }

function Spread({ bars, rating, share, onPick, onPreview }: SpreadProps) {
  const highest = Math.max(...bars.map(({ players }) => players), 1)
  const position = Math.min(Math.max((rating - lowestRating) / (bars.length * ratingPerBar), 0), 1)

  return (
    <div className="relative pt-6" onMouseLeave={() => onPreview(null)}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-strong/80"
        style={{ left: `${position * 100}%` }}
      >
        <span
          className={`numeric absolute top-0 text-sm leading-none whitespace-nowrap text-soft ${position > 0.7 ? 'right-2' : 'left-2'}`}
        >
          <span className="font-bold text-strong">{formatGrouped(rating)}</span> top {roundedShare(share)}
        </span>
      </span>
      <div className="flex h-44 items-end gap-0.5 max-sm:gap-px">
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
  return (
    <div className="grid grid-cols-3 gap-y-4 border-t border-line pt-3 md:grid-cols-6">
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
  const total = Math.max(sum(ladder.players), 1)
  const tiers = ladderTiers(ladder)
  const topRating = ratingOfPlace(ladder, topPlace)
  const shareAt = (rating: number) => playersFrom(ladder, rating) / total
  const marked = previewed ?? picked

  const side = (
    <>
      <Choices label="Mode" value={mode} options={modeOptions} onChange={setMode} />
      <div className="numeric mt-5 text-[2.75rem] leading-none font-bold tracking-tight text-strong">
        Top {roundedShare(shareAt(picked))}
      </div>
      <RatingInput rating={picked} onPick={setPicked} />
      <dl className="mt-4 divide-y divide-line/50 text-sm">
        <Fact label={mode === '2v2' ? 'Teams' : 'Players'} value={formatGrouped(sum(ladder.players))} />
        <Fact label="Diamonds" value={formatGrouped(tiers.at(-1)?.players ?? 0)} />
        <Fact label="Top 100 starts at" value={topRating === null ? '–' : formatGrouped(topRating)} />
      </dl>
    </>
  )

  return (
    <StatsSection id="ranks" title="Ranks" side={side}>
      <Spread
        bars={ladderBars(ladder)}
        rating={marked}
        share={shareAt(marked)}
        onPick={setPicked}
        onPreview={setPreviewed}
      />
      <Tiers tiers={tiers} total={total} />
    </StatsSection>
  )
}

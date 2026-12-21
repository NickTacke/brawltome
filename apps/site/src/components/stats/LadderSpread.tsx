import { useState } from 'react'
import { formatGrouped } from '../player/player-format'
import type { LadderBar, LadderTier } from './ladder'
import { ladderBars, ladderOf, ladderTiers, playersFrom, ratingPerBar, roundedShare, sum, tierAt } from './ladder'
import type { LadderMode, RegionChoice } from './stats-data'

const startRating = 1500
const fewestForWinRate = 20
const modeLabels: Record<LadderMode, string> = { '1v1': '1v1', '2v2': '2v2', solo: 'Solo queue' }
const modes = Object.keys(modeLabels) as LadderMode[]

function ModeSwitch({ mode, onMode }: { mode: LadderMode; onMode: (mode: LadderMode) => void }) {
  return (
    <div className="flex gap-4">
      {modes.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === mode}
          onClick={() => onMode(name)}
          className={`text-sm font-bold transition-colors ${name === mode ? 'text-strong' : 'text-soft hover:text-text'}`}
        >
          {modeLabels[name]}
        </button>
      ))}
    </div>
  )
}

type HeadlineProps = { share: number; rating: number; onRating: (rating: number) => void }

function Headline({ share, rating, onRating }: HeadlineProps) {
  const tier = tierAt(rating)

  return (
    <label className="flex items-baseline gap-2.5 text-lg font-semibold text-soft">
      <span className="numeric text-[2.75rem] leading-none font-bold tracking-tight text-strong">
        Top {roundedShare(share)}
      </span>
      at
      <input
        type="number"
        inputMode="numeric"
        aria-label="Elo"
        value={rating}
        onFocus={(event) => event.target.select()}
        onChange={(event) => onRating(Number(event.target.value))}
        className="numeric w-16 border-b border-line bg-transparent text-center text-lg font-bold text-strong [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
      />
      <span style={{ color: tier.colour }}>{tier.name}</span>
    </label>
  )
}

type BarsProps = {
  bars: LadderBar[]
  rating: number
  onPick: (rating: number) => void
  onPreview: (rating: number | null) => void
}

function Bars({ bars, rating, onPick, onPreview }: BarsProps) {
  const highest = Math.max(...bars.map(({ players }) => players), 1)

  return (
    <div className="flex h-52 items-end gap-0.5 max-sm:gap-px" onMouseLeave={() => onPreview(null)}>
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
            className={`w-full rounded-t-[0.125rem] transition-[height,opacity] duration-200 ease-out ${bar.rating > rating ? 'opacity-35' : ''}`}
            style={{ height: `${Math.max(1, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
          />
        </button>
      ))}
    </div>
  )
}

function TierStrip({ tiers, total, span }: { tiers: LadderTier[]; total: number; span: number }) {
  return (
    <div className="mt-2 grid grid-cols-3 gap-y-4 border-t border-line pt-3 md:grid-cols-6 min-[1650px]:flex">
      {tiers.map((tier) => (
        <div
          key={tier.name}
          className="flex min-w-0 items-center gap-2 min-[1650px]:shrink-0 min-[1650px]:justify-center"
          style={{ flexBasis: `${((tier.to - tier.from) / span) * 100}%` }}
        >
          <img src={`/images/banners/${tier.name}.png`} alt="" className="h-12 w-9 shrink-0 object-contain" />
          <span className="numeric min-w-0 text-xs leading-snug text-soft">
            <span className="block font-bold text-text">{tier.name}</span>
            <span className="block text-base leading-tight font-bold text-strong">
              {roundedShare(tier.players / total)}
            </span>
            <span className="block whitespace-nowrap">
              {tier.players < fewestForWinRate ? '–' : `${Math.round(tier.winRate * 100)}% wins`}
            </span>
          </span>
        </div>
      ))}
    </div>
  )
}

export function LadderSpread({ region }: { region: RegionChoice }) {
  const [mode, setMode] = useState<LadderMode>('1v1')
  const [picked, setPicked] = useState(startRating)
  const [previewed, setPreviewed] = useState<number | null>(null)
  const rating = previewed ?? picked
  const ladder = ladderOf(mode, region)
  const total = Math.max(sum(ladder.players), 1)
  const bars = ladderBars(ladder)

  return (
    <section aria-label="Ranks">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <Headline share={playersFrom(ladder, rating) / total} rating={rating} onRating={setPicked} />
        <div className="flex flex-col items-end gap-1 max-sm:w-full max-sm:flex-row max-sm:items-baseline max-sm:justify-between">
          <ModeSwitch mode={mode} onMode={setMode} />
          <span className="numeric text-[0.8125rem] text-soft">
            <span className="font-bold text-strong">{formatGrouped(sum(ladder.players))}</span>{' '}
            {mode === '2v2' ? 'teams' : 'players'}
          </span>
        </div>
      </div>
      <div className="mt-4">
        <Bars bars={bars} rating={rating} onPick={setPicked} onPreview={setPreviewed} />
      </div>
      <TierStrip tiers={ladderTiers(ladder)} total={total} span={bars.length * ratingPerBar} />
    </section>
  )
}

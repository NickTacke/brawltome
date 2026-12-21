import { useState } from 'react'
import { ladderBars, ladderCounts, ladderTiers, lowestRating, shareAbove, tierAt } from './ladder'
import { widePage } from './page-width'
import { RegionSelect } from './RegionSelect'
import { StatsHeader } from './StatsHeader'
import type { RegionChoice } from './stats-data'
import { stats } from './stats-data'

const startRating = 1500
const tallestBarRem = 19

function topShare(share: number): string {
  const value = share * 100

  if (value >= 10) {
    return `${Math.round(value)}%`
  }

  return `${value < 0.1 ? '<0.1' : value.toFixed(1)}%`
}

export function RanksView() {
  const [region, setRegion] = useState<RegionChoice>('all')
  const [picked, setPicked] = useState(startRating)
  const [hovered, setHovered] = useState<number | null>(null)
  const rating = hovered ?? picked
  const counts = ladderCounts(region)
  const bars = ladderBars(counts)
  const tiers = ladderTiers(counts)
  const highest = Math.max(...bars.map(({ players }) => players))
  const playerCount = counts.reduce((sum, count) => sum + count, 0)
  const span = counts.length * 10

  return (
    <div className={widePage}>
      <StatsHeader
        view="ranks"
        note={`Season ${stats.season} so far, ${playerCount.toLocaleString('en-GB')} ranked 1v1 players`}
        filters={<RegionSelect region={region} onRegion={setRegion} />}
      />
      <div className="mt-10 flex items-end gap-5">
        <span className="numeric text-8xl leading-none font-bold tracking-tight text-strong">
          Top {topShare(shareAbove(counts, rating))}
        </span>
        <label className="flex items-baseline gap-3 pb-1.5 text-2xl font-semibold text-soft">
          at
          <input
            type="number"
            inputMode="numeric"
            aria-label="Elo"
            value={rating}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setPicked(Number(event.target.value))}
            className="numeric w-24 border-b border-line bg-transparent text-2xl font-bold text-strong [appearance:textfield] focus:border-primary focus:outline-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span style={{ color: tierAt(rating).colour }}>{tierAt(rating).name}</span>
        </label>
      </div>
      <div
        className="mt-6 flex items-end gap-[0.1875rem]"
        style={{ height: `${tallestBarRem}rem` }}
        onMouseLeave={() => setHovered(null)}
      >
        {bars.map((bar) => {
          const isReached = bar.rating <= rating

          return (
            <button
              key={bar.rating}
              type="button"
              tabIndex={-1}
              aria-label={`${bar.rating} Elo`}
              onMouseEnter={() => setHovered(bar.rating)}
              onClick={() => setPicked(bar.rating)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`w-full rounded-t-[0.1875rem] transition-[height,opacity] duration-200 ease-out ${isReached ? '' : 'opacity-30'}`}
                style={{ height: `${Math.max(0.6, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
              />
            </button>
          )
        })}
      </div>
      <div className="relative mt-3 h-44 border-t border-line">
        {tiers.map((tier) => (
          <div
            key={tier.name}
            className="absolute top-3 flex flex-col items-center"
            style={{
              left: `${((tier.from - lowestRating) / span) * 100}%`,
              width: `${((tier.to - tier.from) / span) * 100}%`,
            }}
          >
            <img src={`/images/banners/${tier.name}.png`} alt="" className="h-24 w-auto object-contain" />
            <span className="mt-2 font-bold text-strong">
              {tier.name} <span className="numeric text-soft">{topShare(tier.share)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

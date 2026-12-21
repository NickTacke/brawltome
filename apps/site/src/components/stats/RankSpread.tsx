import { formatGrouped } from '../player/player-format'
import { sectionTitle } from '../player/player-styles'
import type { LadderTier } from './ladder'
import {
  ladderBars,
  ladderCounts,
  ladderTiers,
  lowestRating,
  playerCount,
  playersAbove,
  ratingPerBar,
  roundedShare,
  tierAt,
} from './ladder'
import type { RegionChoice } from './stats-data'

type RankSpreadProps = {
  region: RegionChoice
  rating: number
  onPick: (rating: number) => void
  onPreview: (rating: number | null) => void
}

function TierTile({ tier, share, isCurrent }: { tier: LadderTier; share: number; isCurrent: boolean }) {
  return (
    <>
      <img
        src={`/images/banners/${tier.name}.png`}
        alt=""
        className="h-[3.25rem] w-[2.375rem] shrink-0 object-contain transition-transform duration-150 group-hover:scale-110 motion-reduce:group-hover:scale-100"
      />
      <span className="min-w-0">
        <span className={`block truncate text-xs font-bold ${isCurrent ? 'text-strong' : 'text-soft'}`}>
          {tier.name}
        </span>
        <span className="numeric block text-xl leading-tight font-bold tracking-tight text-strong">
          {roundedShare(share)}
        </span>
        <span className="numeric block text-xs text-soft">{formatGrouped(tier.players)}</span>
      </span>
      <span
        className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-opacity duration-150 ${isCurrent ? '' : 'opacity-0 group-hover:opacity-60'}`}
        style={{ backgroundColor: `color-mix(in srgb, ${tier.colour} 70%, var(--color-ink))` }}
        aria-hidden="true"
      />
    </>
  )
}

function RatingMarker({ position, rating, share }: { position: number; rating: number; share: number }) {
  // the label turns to the other side of its line before it runs out of the chart
  const side = position > 0.8 ? 'right-full mr-2' : 'left-full ml-2'

  return (
    <div
      className="pointer-events-none absolute inset-y-0 w-px bg-strong/70"
      style={{ left: `${position * 100}%` }}
      aria-hidden="true"
    >
      <span className={`numeric absolute top-0 text-sm leading-none font-bold whitespace-nowrap text-strong ${side}`}>
        {formatGrouped(rating)} <span className="font-normal text-soft">Top {roundedShare(share)}</span>
      </span>
    </div>
  )
}

export function RankSpread({ region, rating, onPick, onPreview }: RankSpreadProps) {
  const counts = ladderCounts(region)
  const total = playerCount(counts)
  const bars = ladderBars(counts)
  const tiers = ladderTiers(counts)
  const highest = Math.max(...bars.map(({ players }) => players))
  const span = bars.length * ratingPerBar
  const positionOf = (value: number) => Math.min(Math.max((value - lowestRating) / span, 0), 1)

  return (
    <section aria-labelledby="ranks">
      <h2 id="ranks" className={sectionTitle}>
        Ranks
      </h2>
      <div className="mt-1 grid grid-cols-3 gap-x-2 gap-y-2 sm:grid-cols-6 sm:gap-x-6">
        {tiers.map((tier) => (
          <button
            key={tier.name}
            type="button"
            onClick={() => onPick(tier.from)}
            onMouseEnter={() => onPreview(tier.from)}
            onMouseLeave={() => onPreview(null)}
            className="group relative flex min-w-0 items-center gap-2 pb-1.5 sm:gap-2.5 text-left"
          >
            <TierTile tier={tier} share={tier.players / total} isCurrent={tierAt(rating).name === tier.name} />
          </button>
        ))}
      </div>
      <div className="relative mt-5 pt-5">
        <RatingMarker position={positionOf(rating)} rating={rating} share={playersAbove(counts, rating) / total} />
        <div className="flex h-44 items-end gap-0.5">
          {bars.map((bar) => (
            <button
              key={bar.rating}
              type="button"
              tabIndex={-1}
              aria-label={`${bar.rating} Elo`}
              onMouseEnter={() => onPreview(bar.rating)}
              onMouseLeave={() => onPreview(null)}
              onClick={() => onPick(bar.rating)}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <span
                className={`w-full rounded-t-[0.125rem] transition-[height,opacity] duration-200 ease-out ${bar.rating < rating ? 'opacity-35' : 'opacity-90'}`}
                style={{ height: `${Math.max(1, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="numeric relative mt-1.5 h-5 border-t border-line pt-1.5 text-xs text-soft">
        {tiers.slice(1).map((tier) => (
          <span
            key={tier.name}
            className="absolute -translate-x-1/2"
            style={{ left: `${positionOf(tier.from) * 100}%` }}
          >
            {formatGrouped(tier.from)}
          </span>
        ))}
      </div>
    </section>
  )
}

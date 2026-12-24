import { formatGrouped, rankBanner } from '../player-format'
import type { RatingScale } from './chart-scale'
import { depthOf, ranksWithin, ticksOf } from './chart-scale'

// percent of the height, so a number never runs into a rank's or out of the top
const closestToRank = 14
const highestTick = 3

function Tick({ rating, depth }: { rating: number; depth: number }) {
  return (
    <div className="absolute inset-x-0 border-t border-line/40" style={{ top: `${depth}%` }}>
      <span className="numeric absolute -top-2 right-full pr-2.5 text-xs text-soft">{formatGrouped(rating)}</span>
    </div>
  )
}

type Rank = ReturnType<typeof ranksWithin>[number]

function RankLine({ rank: { name, rating, colour }, depth }: { rank: Rank; depth: number }) {
  return (
    <div
      className="absolute inset-x-0 z-[1] border-t"
      style={{ top: `${depth}%`, borderColor: `color-mix(in oklab, ${colour} 60%, transparent)` }}
    >
      <span className="absolute right-full flex w-max -translate-y-1/2 items-center gap-1 pr-2.5">
        <img src={rankBanner(name)} alt={name} className="h-6 w-4 max-w-none object-contain" />
        <span className="numeric text-xs font-bold" style={{ color: colour }}>
          {formatGrouped(rating)}
        </span>
      </span>
    </div>
  )
}

// the ratings beside the graph, and where a rank begins
export function ChartGuides({ scale }: { scale: RatingScale }) {
  const ranks = ranksWithin(scale).map((rank) => ({ rank, depth: depthOf(rank.rating, scale) }))
  const isClear = (depth: number) => ranks.every((rank) => Math.abs(depth - rank.depth) > closestToRank)

  const ticks = ticksOf(scale)
    .map((rating) => ({ rating, depth: depthOf(rating, scale) }))
    .filter(({ depth }) => depth > highestTick && isClear(depth))

  return (
    <div aria-hidden="true">
      {ticks.map((tick) => (
        <Tick key={tick.rating} {...tick} />
      ))}
      {ranks.map((each) => (
        <RankLine key={each.rank.name} {...each} />
      ))}
    </div>
  )
}

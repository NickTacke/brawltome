import type { HomeLadder } from '../../server/home-ladders'
import {
  chartPosition,
  countsFromTop,
  fewestForChart,
  fewestGames,
  ladderBars,
  playersFrom,
  shareText,
  sum,
} from '../stats/ladder'
import { formatGrouped } from './player-format'
import type { Placed } from './side-summary'

export type LadderShare = {
  // from their own rating or place up, so a small one is good
  fromTop: number
  ladder: HomeLadder
  total: number
}

export function nounOf({ mode }: Pick<HomeLadder, 'mode'>): 'players' | 'teams' {
  return mode === '2v2' ? 'teams' : 'players'
}

// null for someone the ladder doesn't list, or on one with too few players to say anything
export function ladderShareOf({ games, rating, regionRank }: Placed, ladder: HomeLadder | null): LadderShare | null {
  const total = sum(ladder?.players ?? [])

  if (!ladder || games < fewestGames || total < fewestForChart) {
    return null
  }

  // a place on the board is exact, the ladder counts in steps of ten elo
  const place = regionRank ?? playersFrom(ladder, rating)

  return { fromTop: Math.min(Math.max(place, 1) / total, 1), ladder, total }
}

// the line at a rating, with its label on the side that has room
function RatingMarker({ position, rating, share }: { position: number; rating: number; share: LadderShare }) {
  const labelSide = position > 0.5 ? 'right-2.5 text-right' : 'left-2.5'

  return (
    <div className="absolute inset-y-0 w-px bg-strong/80" style={{ left: `${position * 100}%` }}>
      <div className={`numeric absolute top-0 whitespace-nowrap ${labelSide}`}>
        <div className="text-2xl leading-none font-bold tracking-tight text-strong max-sm:text-xl max-sm:leading-none">
          {shareText(share.fromTop)}
        </div>
        <div className="mt-1.5 text-[0.8125rem] leading-none text-soft">
          {formatGrouped(rating)} Elo in {share.ladder.region}
        </div>
      </div>
    </div>
  )
}

export function LadderCard({ rating, share }: { rating: number; share: LadderShare }) {
  const bars = ladderBars(share.ladder)
  const highest = Math.max(...bars.map(({ players }) => players), 1)
  const ownBar = bars.findLast((bar) => bar.rating <= rating) ?? bars[0]
  const isFromTop = countsFromTop(share.fromTop)

  // the bright bars are the players the headline counts
  const isBright = (bar: (typeof bars)[number]) =>
    bar === ownBar || (isFromTop ? bar.rating >= rating : bar.rating < rating)

  return (
    <div className="w-[min(26rem,calc(100vw-3.625rem))] p-2 text-left">
      <div className="relative pt-14">
        <RatingMarker position={chartPosition(rating, bars)} {...{ rating, share }} />
        <div className="flex h-26 items-end gap-px">
          {bars.map((bar) => (
            <span
              key={bar.rating}
              className={`min-w-0 flex-1 rounded-t-[1px] ${isBright(bar) ? '' : 'opacity-40'}`}
              style={{ height: `${Math.max(1.5, (bar.players / highest) * 100)}%`, backgroundColor: bar.colour }}
            />
          ))}
        </div>
      </div>
      <div className="border-t border-line pt-2.5 numeric text-[0.8125rem] leading-none text-soft">
        {formatGrouped(share.total)} {nounOf(share.ladder)} with {fewestGames}+ games
      </div>
    </div>
  )
}

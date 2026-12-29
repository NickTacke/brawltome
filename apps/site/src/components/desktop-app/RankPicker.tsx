import { rankBanner } from '../player/player-format'
import type { Rank } from './night'
import { ranks } from './night'

type RankPickerProps = { rank: Rank; onRank: (rank: Rank) => void }

// the game's own banners, so a visitor finds their rank by its colour. the night then plays at that rank
export function RankPicker({ rank, onRank }: RankPickerProps) {
  return (
    <fieldset className="shrink-0">
      <legend className="sr-only">Your rank</legend>
      <span className="flex items-start gap-1.5">
        {ranks.map((tier) => (
          <button
            key={tier}
            type="button"
            title={tier}
            aria-label={tier}
            aria-pressed={tier === rank}
            onClick={() => onRank(tier)}
            className="group w-[2.125rem] cursor-pointer"
          >
            <img
              src={rankBanner(tier)}
              alt=""
              className={`block w-full transition-opacity ${tier === rank ? '' : 'opacity-40 group-hover:opacity-75'}`}
            />
          </button>
        ))}
      </span>
    </fieldset>
  )
}

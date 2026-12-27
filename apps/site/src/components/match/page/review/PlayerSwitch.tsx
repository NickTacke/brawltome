import { LegendMark } from '../../LegendMark'
import type { MatchPlayer } from '../../match-players'

type PlayerSwitchProps = { players: MatchPlayer[]; picked: MatchPlayer; onPick: (slot: number) => void }

// whose numbers a section shows. the pick is the page's, so every section follows it
export function PlayerSwitch({ players, picked, onPick }: PlayerSwitchProps) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {players.map(({ slot, player }) => {
        const isPicked = slot === picked.slot

        return (
          <button
            key={slot}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onPick(slot)}
            className={`flex h-9 cursor-pointer pointer-coarse:h-11 items-center gap-2 rounded-md px-2.5 text-sm font-semibold transition-colors ${isPicked ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
          >
            <LegendMark player={player} slot={slot} className="size-5 rounded" isDecorative />
            {/* four names don't fit a phone, so there only the picked one has its name beside it */}
            <span className={`max-w-32 truncate ${isPicked || players.length <= 2 ? '' : 'max-sm:sr-only'}`}>
              {player.name}
            </span>
          </button>
        )
      })}
    </div>
  )
}

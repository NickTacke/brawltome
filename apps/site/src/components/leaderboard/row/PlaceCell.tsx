import type { LeaderboardEntry } from '@brawltome/contracts'
import { placeMoveTitle } from '../board-row'

const topPlaces: Record<number, string> = {
  1: 'font-bold text-gold',
  2: 'font-bold text-silver',
  3: 'font-bold text-bronze',
}

type DayChange = NonNullable<LeaderboardEntry['dayChange']>

function moveColour({ placesClimbed, wins, losses }: DayChange): string {
  // passed by others without playing, which isn't a loss
  if (wins + losses === 0) {
    return 'text-soft/60'
  }

  return placesClimbed > 0 ? 'text-record-win' : 'text-record-loss'
}

function PlaceMove({ dayChange }: { dayChange: DayChange }) {
  const { placesClimbed } = dayChange

  if (placesClimbed === 0) {
    return null
  }

  return (
    <span
      title={placeMoveTitle(placesClimbed)}
      className="flex items-center gap-1 numeric text-xs font-medium text-soft"
    >
      <svg
        viewBox="0 0 8 6"
        className={`h-1.5 w-2 shrink-0 ${placesClimbed > 0 ? '' : 'rotate-180'} ${moveColour(dayChange)}`}
        aria-hidden="true"
      >
        <path d="M4 0.4 7.6 5.6H0.4Z" fill="currentColor" />
      </svg>
      <span className="sr-only">{placesClimbed > 0 ? 'up' : 'down'}</span>
      {Math.abs(placesClimbed)}
    </span>
  )
}

type PlaceCellProps = { place: number; dayChange: LeaderboardEntry['dayChange']; isFound: boolean }

// places end on one line, so the moves beside them start on one
export function PlaceCell({ place, dayChange, isFound }: PlaceCellProps) {
  const plainStyle = isFound ? 'font-bold text-strong' : 'font-medium text-soft/80'

  return (
    <div className="flex items-center gap-2.5 max-md:flex-col max-md:gap-0.5">
      <span className={`flex numeric text-base md:w-(--place-number) md:justify-end ${topPlaces[place] ?? plainStyle}`}>
        {place}
      </span>
      {dayChange && <PlaceMove dayChange={dayChange} />}
    </div>
  )
}

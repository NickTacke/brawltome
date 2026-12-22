import type { LeaderboardEntry } from '@brawltome/contracts'
import { placeMoveTitle } from '../board-row'
import { PlaceMove } from './PlaceMove'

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

type PlaceCellProps = { place: number; dayChange: LeaderboardEntry['dayChange']; isFound: boolean }

// places end on one line, so the moves beside them start on one
export function PlaceCell({ place, dayChange, isFound }: PlaceCellProps) {
  const plainStyle = isFound ? 'font-bold text-strong' : 'font-medium text-soft/80'

  return (
    <div className="flex items-center gap-2.5 max-md:flex-col max-md:gap-0.5">
      <span className={`flex numeric text-base md:w-(--place-number) md:justify-end ${topPlaces[place] ?? plainStyle}`}>
        {place}
      </span>
      {dayChange && (
        <PlaceMove
          placesClimbed={dayChange.placesClimbed}
          title={placeMoveTitle(dayChange.placesClimbed)}
          colourStyle={moveColour(dayChange)}
        />
      )}
    </div>
  )
}

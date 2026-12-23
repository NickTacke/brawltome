import type { LeaderboardEntry } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { entryPlayers } from '../../home/entry-players'
import { aboveRowLinkStyle } from '../../table-styles'
import { placeMoveTitle } from '../board-row'
import { PlaceMove } from './PlaceMove'

type DayChange = NonNullable<LeaderboardEntry['dayChange']>

function moveColour({ placesClimbed, wins, losses }: DayChange): string {
  // passed by others without playing, which isn't a loss
  if (wins + losses === 0) {
    return 'text-soft/60'
  }

  return placesClimbed > 0 ? 'text-record-win' : 'text-record-loss'
}

// has a note of its own over the row's link, so it opens the row's player too
export function DayMove({ entry }: { entry: LeaderboardEntry }) {
  const { dayChange } = entry
  const [player] = entryPlayers(entry)

  if (!dayChange || dayChange.placesClimbed === 0 || !player) {
    return null
  }

  const title = placeMoveTitle(dayChange.placesClimbed)

  return (
    <>
      <span className="sr-only">{title}</span>
      {/* the player's name is the same link, once is enough for a keyboard and a screen reader */}
      <Link
        to="/player/$id"
        params={{ id: String(player.brawlhallaId) }}
        preload={false}
        tabIndex={-1}
        aria-hidden="true"
        className={aboveRowLinkStyle}
      >
        <PlaceMove placesClimbed={dayChange.placesClimbed} title={title} colourStyle={moveColour(dayChange)} />
      </Link>
    </>
  )
}

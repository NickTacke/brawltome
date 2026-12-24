import { useState } from 'react'
import { entryPlayers } from '../../home/entry-players'
import { winPercent } from '../../player/player-format'
import { columnsStyle, guildColumnStyle, rowHeightStyle } from '../board-columns'
import type { BoardEntry } from '../board-row'
import { rowElementId, rowKey } from '../board-row'
import { DayElo } from './DayElo'
import { DayMove } from './DayMove'
import { GamesBar } from './GamesBar'
import { GuildLinks } from './GuildLinks'
import { PhoneElo } from './PhoneElo'
import { PlaceCell } from './PlaceCell'
import { Rating } from './Rating'
import { RowPlayers } from './RowPlayers'

export type BoardRowProps = {
  entry: BoardEntry
  // how many games fill the bar, the same on every page of a board
  fullBarGames: number
  isRegionShown: boolean
  isFound: boolean
}

export function BoardRow({ entry, fullBarGames, isRegionShown, isFound }: BoardRowProps) {
  const [isDayShown, setIsDayShown] = useState(false)
  const backgroundStyle = isFound ? 'bg-white/[0.15]' : 'even:bg-black/[0.08] hover:bg-white/[0.05]'
  const statStyle = 'text-right numeric text-sm whitespace-nowrap max-md:hidden'

  return (
    <tr
      id={rowElementId(rowKey(entry))}
      className={`group/row relative rounded-md ${rowHeightStyle(entryPlayers(entry).length)} ${backgroundStyle} ${columnsStyle}`}
    >
      <td>
        <PlaceCell place={entry.standing} isFound={isFound}>
          <DayMove entry={entry} />
        </PlaceCell>
      </td>
      <td className="min-w-0">
        <RowPlayers entry={entry} isRegionShown={isRegionShown} isDayShown={isDayShown} />
      </td>
      <td className="max-md:h-full">
        <Rating {...entry} />
        <PhoneElo entry={entry} isDayShown={isDayShown} onDayShown={setIsDayShown} />
      </td>
      <td className="flex justify-end max-md:hidden">
        {entry.ownRating === undefined ? (
          <DayElo entry={entry} />
        ) : (
          <span className="numeric text-sm text-soft">{entry.ownRating}</span>
        )}
      </td>
      <td className={`truncate text-sm text-soft ${guildColumnStyle}`}>
        <GuildLinks entry={entry} />
      </td>
      <td className={`${statStyle} text-soft`}>
        {entry.wins}W {entry.losses}L
      </td>
      <td className={`${statStyle} text-text`}>{Math.round(winPercent(entry.wins, entry.games))}%</td>
      <td className="max-lg:hidden">
        <GamesBar entry={entry} fullBarGames={fullBarGames} />
      </td>
    </tr>
  )
}

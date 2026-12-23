import type { LeaderboardEntry } from '@brawltome/contracts'
import { useState } from 'react'
import { rowHeightStyle } from '../leaderboard/board-columns'
import { DayElo } from '../leaderboard/row/DayElo'
import { DayMove } from '../leaderboard/row/DayMove'
import { PhoneElo } from '../leaderboard/row/PhoneElo'
import { PlaceCell } from '../leaderboard/row/PlaceCell'
import { Rating } from '../leaderboard/row/Rating'
import { RowPlayers } from '../leaderboard/row/RowPlayers'
import { winPercent } from '../player/player-format'
import { entryPlayers } from './entry-players'
import { recordColumnStyle, topPlayersGridStyle, winRateColumnStyle } from './top-columns'

const statStyle = 'text-right numeric text-sm whitespace-nowrap'

export function TopPlayerRow({ entry, isRegionShown }: { entry: LeaderboardEntry; isRegionShown: boolean }) {
  const [isDayShown, setIsDayShown] = useState(false)
  const heightStyle = rowHeightStyle(entryPlayers(entry).length)

  return (
    <tr
      className={`group/row relative rounded-md even:bg-black/[0.08] hover:bg-white/[0.05] ${heightStyle} ${topPlayersGridStyle}`}
    >
      <td>
        <PlaceCell place={entry.standing} isFound={false}>
          <DayMove entry={entry} />
        </PlaceCell>
      </td>
      <td className="min-w-0">
        <RowPlayers entry={entry} isRegionShown={isRegionShown} isDayShown={isDayShown} isStacked />
      </td>
      <td className="max-md:h-full">
        <Rating rating={entry.rating} peakRating={entry.peakRating} />
        <PhoneElo entry={entry} isDayShown={isDayShown} onDayShown={setIsDayShown} />
      </td>
      <td className="flex justify-end max-md:hidden">
        <DayElo entry={entry} />
      </td>
      <td className={`${statStyle} text-soft ${recordColumnStyle}`}>
        {entry.wins}W {entry.losses}L
      </td>
      <td className={`${statStyle} text-text ${winRateColumnStyle}`}>
        {Math.round(winPercent(entry.wins, entry.games))}%
      </td>
    </tr>
  )
}

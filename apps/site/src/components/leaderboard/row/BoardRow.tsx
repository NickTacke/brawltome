import type { LeaderboardEntry } from '@brawltome/contracts'
import { useState } from 'react'
import { entryPlayers } from '../../home/entry-players'
import { winPercent } from '../../player/player-format'
import { columnsStyle, guildColumnStyle } from '../board-columns'
import { rowElementId, rowKey } from '../board-row'
import { DayElo } from './DayElo'
import { GamesBar } from './GamesBar'
import { GuildLinks } from './GuildLinks'
import { PhoneElo } from './PhoneElo'
import { PlaceCell } from './PlaceCell'
import { RowPlayers } from './RowPlayers'

// the numbers have four digits each, so the slashes line up
function Rating({ rating, peakRating }: LeaderboardEntry) {
  return (
    <span className="flex items-baseline justify-end numeric max-md:hidden">
      <span className="text-lg font-bold text-strong">{rating}</span>
      {peakRating !== null && (
        <>
          <span className="mx-1.5 text-sm text-soft/40 max-lg:hidden">/</span>
          <span className="text-sm text-soft max-lg:hidden">{peakRating}</span>
        </>
      )}
    </span>
  )
}

export type BoardRowProps = {
  entry: LeaderboardEntry
  // how many games fill the bar, the same on every page of a board
  fullBarGames: number
  isRegionShown: boolean
  isFound: boolean
}

export function BoardRow({ entry, fullBarGames, isRegionShown, isFound }: BoardRowProps) {
  const [isDayShown, setIsDayShown] = useState(false)
  const heightStyle = entryPlayers(entry).length > 1 ? 'h-20 md:h-14 lg:h-12' : 'h-14 md:h-12'
  const backgroundStyle = isFound ? 'bg-white/[0.15]' : 'even:bg-black/[0.08] hover:bg-white/[0.05]'
  const statStyle = 'text-right numeric text-sm whitespace-nowrap max-md:hidden'

  return (
    <tr
      id={rowElementId(rowKey(entry))}
      className={`group/row rounded-md ${heightStyle} ${backgroundStyle} ${columnsStyle}`}
    >
      <td>
        <PlaceCell place={entry.standing} dayChange={entry.dayChange} isFound={isFound} />
      </td>
      <td className="min-w-0">
        <RowPlayers entry={entry} isRegionShown={isRegionShown} isDayShown={isDayShown} />
      </td>
      <td className="max-md:h-full">
        <Rating {...entry} />
        <PhoneElo entry={entry} isDayShown={isDayShown} onDayShown={setIsDayShown} />
      </td>
      <td className="relative flex justify-end max-md:hidden">
        <DayElo entry={entry} />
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

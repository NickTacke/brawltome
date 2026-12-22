import type { LeaderboardEntry } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { entryPlayers } from '../../home/entry-players'
import { isValhallan } from '../../player/player-format'
import { regionOption } from '../../regions'
import { dayRecord } from '../board-row'
import { RegionFlag } from './RegionFlag'
import { RowFaces } from './RowFaces'
import { RowNames } from './RowNames'

type PhoneRecordProps = { entry: LeaderboardEntry; isRegionShown: boolean; isDayShown: boolean }
type RowPlayersProps = PhoneRecordProps & { isStacked?: boolean }

// the second line on a phone, which has no room for the columns
function PhoneRecord({ entry, isRegionShown, isDayShown }: PhoneRecordProps) {
  const day = isDayShown ? dayRecord(entry) : null

  return (
    <Link
      to="/player/$id"
      params={{ id: String(entryPlayers(entry)[0].brawlhallaId) }}
      preload={false}
      tabIndex={-1}
      aria-hidden="true"
      className="mt-0.5 flex items-center gap-2 numeric text-sm leading-tight whitespace-nowrap text-soft md:hidden"
    >
      {isRegionShown && !day && (
        <span className="shrink-0 origin-left scale-75">{regionOption(entry.region)?.flag}</span>
      )}
      {day ?? `${entry.wins}W ${entry.losses}L`}
    </Link>
  )
}

export function RowPlayers({ entry, isRegionShown, isDayShown, isStacked }: RowPlayersProps) {
  const players = entryPlayers(entry)

  return (
    <div className="flex min-w-0 items-center gap-4 max-md:gap-3">
      <span className="flex shrink-0 items-center gap-3">
        {isRegionShown && <RegionFlag region={entry.region} />}
        <RowFaces players={players} tier={entry.tier} />
      </span>
      <span className="min-w-0 flex-1">
        <RowNames players={players} isValhallan={isValhallan(entry.tier)} isStacked={isStacked} />
        <PhoneRecord entry={entry} isRegionShown={isRegionShown} isDayShown={isDayShown} />
      </span>
    </div>
  )
}

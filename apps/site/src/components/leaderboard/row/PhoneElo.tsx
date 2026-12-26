import { entryPlayers } from '../../home/entry-players'
import { formatChange } from '../../queue/queue-format'
import { regionOption } from '../../regions'
import { aboveRowLinkStyle } from '../../table-styles'
import type { BoardEntry } from '../board-row'
import { dayRecord } from '../board-row'
import { DayChange } from './DayElo'

type PhoneEloProps = { entry: BoardEntry; isDayShown: boolean; onDayShown: (isShown: boolean) => void }

// everything the row shows, since a screen reader gets the other numbers from columns a phone doesn't have
function spokenRow(entry: BoardEntry): string {
  const { rating, peakRating, ownRating, dayChange, wins, losses, region } = entry

  const facts = [
    ownRating === undefined ? `${rating} Elo` : `${rating} Elo on this legend`,
    peakRating !== null && `peak ${peakRating}`,
    ownRating !== undefined && `${ownRating} Elo in 1v1`,
    dayChange && dayChange.rating !== 0 && `${formatChange(dayChange.rating)} Elo in 24 h`,
    dayRecord(entry),
    `${wins}W ${losses}L this season`,
    regionOption(region)?.label,
  ]

  return facts.filter(Boolean).join(', ')
}

// below the Elo, on a line of its own
function BelowElo({ entry: { ownRating, dayChange } }: { entry: BoardEntry }) {
  if (ownRating !== undefined) {
    return <span className="text-xs text-soft">1v1 {ownRating}</span>
  }

  return dayChange && dayChange.rating !== 0 ? <DayChange change={dayChange.rating} /> : null
}

type PeakProps = { peakRating: number; isTeam: boolean }

// two names need the width, and their row has the height for a line more. the smallest phones have room for neither
function Peak({ peakRating, isTeam }: PeakProps) {
  if (isTeam) {
    return <span className="text-xs text-soft max-[22.4rem]:hidden">Peak {peakRating}</span>
  }

  return (
    <span className="text-xs text-soft">
      <span className="mx-0.5 text-soft/40">/</span>
      {peakRating}
    </span>
  )
}

// a phone has no hover, so a tap shows the day's record. the whole height of the row is the target
export function PhoneElo({ entry, isDayShown, onDayShown }: PhoneEloProps) {
  const isTeam = entryPlayers(entry).length > 1
  const change = entry.dayChange?.rating ?? 0

  return (
    <button
      type="button"
      aria-label={spokenRow(entry)}
      onClick={() => onDayShown(!isDayShown)}
      onBlur={() => onDayShown(false)}
      className={`-ml-3 flex h-full flex-col items-end justify-center pl-3 numeric whitespace-nowrap md:hidden ${aboveRowLinkStyle}`}
    >
      <span className={`flex ${isTeam ? 'flex-col items-end' : 'items-baseline'}`}>
        <span className="text-lg leading-tight font-bold text-strong">{entry.rating}</span>
        {entry.peakRating !== null && <Peak peakRating={entry.peakRating} isTeam={isTeam} />}
      </span>
      {/* one player's Elo keeps its place whether or not it moved today */}
      {(change !== 0 || !isTeam) && (
        <span className="h-5">
          <BelowElo entry={entry} />
        </span>
      )}
    </button>
  )
}

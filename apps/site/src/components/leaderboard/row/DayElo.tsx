import type { LeaderboardEntry } from '@brawltome/contracts'
import { changeColour, formatChange } from '../../queue/queue-format'
import { aboveRowLinkStyle } from '../../table-styles'
import { dayRecord } from '../board-row'

export function DayChange({ change }: { change: number }) {
  return <span className={`numeric text-sm font-semibold ${changeColour(change)}`}>{formatChange(change)}</span>
}

// the note opens beside the value and inside its own row, so it covers nobody else's numbers
export function DayElo({ entry }: { entry: LeaderboardEntry }) {
  const change = entry.dayChange?.rating ?? 0
  const record = dayRecord(entry)

  if (record === null) {
    return change === 0 ? null : <DayChange change={change} />
  }

  return (
    <button
      type="button"
      aria-label={`${formatChange(change)}, ${record}`}
      className={`group/day cursor-help ${aboveRowLinkStyle}`}
    >
      <span className="decoration-soft/60 decoration-dotted underline-offset-4 group-hover/row:underline">
        <DayChange change={change} />
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-full z-10 ml-2 -translate-y-1/2 rounded-sm border border-line bg-raised px-2 py-1 text-xs font-semibold whitespace-nowrap text-strong opacity-0 group-hover/day:opacity-100 group-focus/day:opacity-100"
      >
        {record}
      </span>
    </button>
  )
}

import { Link } from '@tanstack/react-router'
import { formatWhole } from '../../lib'
import type { GuildEntry } from '../../server/guild-board'
import { aboveRowLinkStyle } from '../table-styles'
import type { GuildOrder } from './guild-board-search'
import { guildOrders } from './guild-board-search'
import { numberColumns, numberVisibility } from './number-columns'

function numberOf(guild: GuildEntry, column: GuildOrder): number | null {
  const numbers = {
    lastWeek: guild.lastWeekPoints,
    allTime: guild.guildPoints,
    xp: guild.lifetimeXp,
    averageElo: guild.averageRating,
  }

  const value = numbers[column]

  return value === null ? null : Number(value)
}

function shortNumber(value: number): string {
  if (value < 1_000) {
    return String(value)
  }

  // anything from here on would round to 1000K
  if (value < 999_500) {
    return `${Math.round(value / 1_000)}K`
  }

  const millions = value / 1_000_000

  return `${millions.toFixed(millions < 99.95 ? 1 : 0)}M`
}

type GuildNumberProps = {
  guild: GuildEntry
  column: GuildOrder
  // the number the board is ranked by is written out
  isRanked: boolean
}

export function GuildNumber({ guild, column, isRanked }: GuildNumberProps) {
  const value = numberOf(guild, column)

  if (value === null) {
    return <span className="font-medium text-soft/60">–</span>
  }

  if (column === 'averageElo') {
    return value
  }

  return isRanked ? formatWhole(value) : <span title={formatWhole(value)}>{shortNumber(value)}</span>
}

// over the row's link to show the whole number, so it links to the guild itself
function LinkedNumber({ guild, column }: { guild: GuildEntry; column: GuildOrder }) {
  return (
    <Link
      to="/guild/$id"
      params={{ id: String(guild.clanId) }}
      preload={false}
      tabIndex={-1}
      className={aboveRowLinkStyle}
    >
      <GuildNumber guild={guild} column={column} isRanked={false} />
    </Link>
  )
}

export function NumberCells({ guild, order }: { guild: GuildEntry; order: GuildOrder }) {
  return numberColumns(order).map((column) => {
    const isRanked = column === order
    const weight = isRanked ? 'text-lg font-bold text-strong' : 'text-sm text-soft'

    return (
      <td key={column} className={`text-right numeric ${weight} ${numberVisibility(column, order)}`}>
        {/* a phone hides the column heads */}
        {isRanked && (
          <span className="sr-only md:hidden">{guildOrders.find(({ value }) => value === column)?.label}</span>
        )}
        {isRanked ? (
          <GuildNumber guild={guild} column={column} isRanked />
        ) : (
          <LinkedNumber guild={guild} column={column} />
        )}
      </td>
    )
  })
}

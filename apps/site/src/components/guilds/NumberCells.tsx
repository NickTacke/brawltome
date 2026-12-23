import { formatWhole } from '../../lib'
import type { GuildEntry } from '../../server/guild-board'
import type { GuildOrder } from './guild-board-search'
import { guildOrders } from './guild-board-search'
import { numberColumns, numberVisibility } from './number-columns'
import { RepeatedGuildLink } from './RepeatedGuildLink'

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

// never bare text: react can't put anything beside it once a browser has translated the page
export function GuildNumber({ guild, column, isRanked }: GuildNumberProps) {
  const value = numberOf(guild, column)

  if (value === null) {
    return <span className="font-medium text-soft/60">–</span>
  }

  if (column === 'averageElo') {
    return <span>{value}</span>
  }

  return isRanked ? <span>{formatWhole(value)}</span> : <span title={formatWhole(value)}>{shortNumber(value)}</span>
}

function CellNumber({ guild, column, isRanked }: GuildNumberProps) {
  const value = numberOf(guild, column)
  const isShortened = !isRanked && column !== 'averageElo' && value !== null
  const number = <GuildNumber guild={guild} column={column} isRanked={isRanked} />

  if (!isShortened) {
    return number
  }

  return (
    <>
      <span className="sr-only">{formatWhole(value)}</span>
      <RepeatedGuildLink guildId={guild.clanId}>{number}</RepeatedGuildLink>
    </>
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
        <CellNumber guild={guild} column={column} isRanked={isRanked} />
      </td>
    )
  })
}

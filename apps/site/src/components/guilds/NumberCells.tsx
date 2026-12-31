import type { GuildContract } from '@brawltome/contracts'
import { formatWhole } from '../../lib'
import type { GuildOrder } from './guild-board-search'
import { guildOrders } from './guild-board-search'
import { numberColumns, numberVisibility } from './number-columns'
import { RepeatedGuildLink } from './RepeatedGuildLink'

export function numberOf(guild: GuildContract, column: GuildOrder): number | null {
  const numbers = {
    thisWeek: guild.thisWeek.guildPoints,
    lastWeek: guild.lastWeek.guildPoints,
    allTime: guild.guildPoints,
    xp: guild.lifetimeXp,
    averageElo: guild.oneVsOne.averageRating,
  }

  return numbers[column]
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
  value: number | null
  column: GuildOrder
  // the number the board is ranked by is written out
  isRanked: boolean
}

// never bare text: react can't put anything beside it once a browser has translated the page
export function GuildNumber({ value, column, isRanked }: GuildNumberProps) {
  if (value === null) {
    return <span className="font-medium text-soft/60">–</span>
  }

  if (column === 'averageElo') {
    return <span>{value}</span>
  }

  return isRanked ? <span>{formatWhole(value)}</span> : <span title={formatWhole(value)}>{shortNumber(value)}</span>
}

type CellNumberProps = { guild: GuildContract; column: GuildOrder; isRanked: boolean }

function CellNumber({ guild, column, isRanked }: CellNumberProps) {
  const value = numberOf(guild, column)
  const isShortened = !isRanked && column !== 'averageElo' && value !== null
  const number = <GuildNumber value={value} column={column} isRanked={isRanked} />

  if (!isShortened) {
    return number
  }

  return (
    <>
      <span className="sr-only">{formatWhole(value)}</span>
      <RepeatedGuildLink guildId={guild.id}>{number}</RepeatedGuildLink>
    </>
  )
}

export function NumberCells({ guild, order }: { guild: GuildContract; order: GuildOrder }) {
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

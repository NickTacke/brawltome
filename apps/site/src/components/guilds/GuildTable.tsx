import type { GuildBoardPage } from '../../server/guild-board'
import { columnLabel } from '../player/player-styles'
import { skeletonBarStyle } from '../table-styles'
import { GuildRow } from './GuildRow'
import type { GuildOrder } from './guild-board-search'
import { guildBoardPageSize, guildOrders } from './guild-board-search'
import { guildColumns, guildColumnsStyle, ranksColumnStyle, topPlayerColumnStyle } from './guild-styles'
import { numberColumns, numberVisibility } from './number-columns'

const numberLabel = `${columnLabel} text-right!`

function GuildTableHead({ order }: { order: GuildOrder }) {
  return (
    <thead className="sticky top-0 z-30 block border-y border-line/40 bg-ink max-md:hidden">
      <tr className={`h-10 ${guildColumnsStyle}`}>
        <th scope="col" className={`${columnLabel} w-14 text-center!`}>
          #
        </th>
        <th scope="col" className={columnLabel}>
          Guild
        </th>
        {numberColumns(order).map((column) => (
          <th
            key={column}
            scope="col"
            className={`${numberLabel} ${numberVisibility(column, order)} ${column === order ? 'text-strong!' : ''}`}
          >
            {guildOrders.find(({ value }) => value === column)?.label}
          </th>
        ))}
        <th scope="col" className={`${columnLabel} ${ranksColumnStyle}`}>
          Ranks
        </th>
        <th scope="col" className={`${columnLabel} ${topPlayerColumnStyle}`}>
          Top player
        </th>
        <th scope="col" className={`${numberLabel} max-lg:hidden`}>
          Members
        </th>
      </tr>
    </thead>
  )
}

function Message({ text }: { text: string }) {
  return (
    <tr className="block">
      <td className="block py-16 text-center text-soft">{text}</td>
    </tr>
  )
}

function SkeletonRow() {
  return (
    <tr className={`h-14 rounded-md even:bg-black/[0.08] md:h-12 ${guildColumnsStyle}`}>
      <td className="flex w-14 justify-center">
        <span className={`${skeletonBarStyle} w-5`} />
      </td>
      <td>
        <span className={`${skeletonBarStyle} w-32`} />
      </td>
      <td>
        <span className={`${skeletonBarStyle} ml-auto w-14`} />
      </td>
    </tr>
  )
}

export type GuildTableProps = {
  // null when the board couldn't be read
  board: GuildBoardPage | null
  order: GuildOrder
  page: number
  // the id of a guild that was searched for
  found: number | undefined
  isLoading: boolean
}

function GuildTableBody({ board, order, page, found, isLoading }: GuildTableProps) {
  if (isLoading) {
    return Array.from({ length: guildBoardPageSize }, (_, index) => index).map((index) => <SkeletonRow key={index} />)
  }

  if (board === null) {
    return <Message text="The guilds couldn't be loaded" />
  }

  if (board.totalRows === 0) {
    return <Message text="No guilds on this board yet" />
  }

  if (board.entries.length === 0) {
    return <Message text={`Page ${page} is past the end of this board`} />
  }

  return board.entries.map((guild) => (
    <GuildRow
      key={guild.clanId}
      guild={guild}
      order={order}
      fullBarMembers={board.mostRatedMembers}
      isFound={guild.clanId === found}
    />
  ))
}

// a grid per row, so the columns can change with the screen
export function GuildTable(props: GuildTableProps) {
  return (
    <table className="-mx-3 block" style={guildColumns(props.order)}>
      <GuildTableHead order={props.order} />
      <tbody className="block">
        <GuildTableBody {...props} />
      </tbody>
    </table>
  )
}

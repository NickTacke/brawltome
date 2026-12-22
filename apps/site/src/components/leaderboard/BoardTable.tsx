import type { LeaderboardEntry } from '@brawltome/contracts'
import { columnLabel } from '../player/player-styles'
import { boardColumns, columnsStyle, guildColumnStyle } from './board-columns'
import type { RowKey } from './board-row'
import { rowKey } from './board-row'
import type { BoardPage } from './leaderboard-search'
import { defaultPageSize } from './leaderboard-search'
import { BoardRow } from './row/BoardRow'
import { BoardRowSkeleton } from './row/BoardRowSkeleton'

function BoardHead({ isTeams }: { isTeams: boolean }) {
  const numberLabel = `${columnLabel} text-right!`

  return (
    <thead className="sticky top-0 z-20 block border-y border-line/40 bg-ink max-md:hidden">
      <tr className={`h-10 ${columnsStyle}`}>
        <th scope="col" className={`w-(--place-number) ${numberLabel}`}>
          #
        </th>
        <th scope="col" className={columnLabel}>
          {isTeams ? 'Team' : 'Player'}
        </th>
        <th scope="col" className={numberLabel}>
          {/* a tablet has no room for the peak */}
          <span className="max-lg:hidden">Current / Peak</span>
          <span className="lg:hidden">Elo</span>
        </th>
        <th scope="col" className={numberLabel}>
          24 h
        </th>
        <th scope="col" className={`${columnLabel} ${guildColumnStyle}`}>
          {isTeams ? 'Guilds' : 'Guild'}
        </th>
        <th scope="col" className={numberLabel}>
          Record
        </th>
        <th scope="col" className={numberLabel}>
          Win rate
        </th>
        <th scope="col" className={`${columnLabel} max-lg:hidden`}>
          Games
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

export type BoardTableProps = {
  // null when the board couldn't be read
  board: BoardPage | null
  page: number
  // the key of a row that was searched for
  found: RowKey | undefined
  isLoading: boolean
  isTeams: boolean
  // a board of one region would repeat the same flag on every row
  isRegionShown: boolean
}

type RowsProps = Pick<BoardTableProps, 'found' | 'isRegionShown'> & { entries: LeaderboardEntry[]; highGames: number }

function Rows({ entries, highGames, found, isRegionShown }: RowsProps) {
  return entries.map((entry) => {
    const key = rowKey(entry)

    return (
      <BoardRow
        key={`${key}-${entry.standing}`}
        entry={entry}
        fullBarGames={highGames}
        isRegionShown={isRegionShown}
        isFound={key === found}
      />
    )
  })
}

function BoardBody({ board, page, found, isLoading, isTeams, isRegionShown }: BoardTableProps) {
  if (isLoading) {
    return Array.from({ length: defaultPageSize }, (_, index) => index).map((index) => (
      <BoardRowSkeleton key={index} index={index} avatarCount={isTeams ? 2 : 1} />
    ))
  }

  if (board === null) {
    return <Message text="The leaderboard couldn't be loaded" />
  }

  if (board.totalRows === 0) {
    return <Message text="Nobody on this board yet" />
  }

  if (board.entries.length === 0) {
    return <Message text={`Page ${page} is past the end of this board`} />
  }

  return <Rows entries={board.entries} highGames={board.highGames} found={found} isRegionShown={isRegionShown} />
}

// a grid per row, so the columns can change with the screen
export function BoardTable(props: BoardTableProps) {
  const largestPlace = props.page * (props.board?.pageSize ?? defaultPageSize)

  return (
    <table className="-mx-3 block" style={boardColumns(largestPlace)}>
      <BoardHead isTeams={props.isTeams} />
      <tbody className="block">
        <BoardBody {...props} />
      </tbody>
    </table>
  )
}

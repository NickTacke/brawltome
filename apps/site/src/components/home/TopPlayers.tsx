import type { LeaderboardEntry } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { rowKey } from '../leaderboard/board-row'
import { BoardRowSkeleton } from '../leaderboard/row/BoardRowSkeleton'
import { TableMessage } from '../TableMessage'
import { SectionHeader, viewAllStyle } from './SectionHeader'
import { TopPlayerRow } from './TopPlayerRow'
import { TopPlayersHead } from './TopPlayersHead'
import { TopTable } from './TopTable'
import { topPlayersGridStyle } from './top-columns'

type TopPlayersProps = {
  // null when the board couldn't be read
  entries: LeaderboardEntry[] | null
  filters: ReactNode
  isLoading: boolean
  isTeams: boolean
  // a board of one region would repeat the same flag on every row
  isRegionShown: boolean
}

const skeletonRows = [0, 1, 2, 3, 4]

function TableBody({ entries, isLoading, isTeams, isRegionShown }: Omit<TopPlayersProps, 'filters'>) {
  if (isLoading) {
    return skeletonRows.map((index) => (
      <BoardRowSkeleton key={index} index={index} avatarCount={isTeams ? 2 : 1} gridStyle={topPlayersGridStyle} />
    ))
  }

  if (entries === null) {
    return <TableMessage text="The leaderboard couldn't be loaded" />
  }

  if (entries.length === 0) {
    return <TableMessage text="Nobody on this board yet" />
  }

  return entries.map((entry) => (
    <TopPlayerRow key={`${rowKey(entry)}-${entry.standing}`} entry={entry} isRegionShown={isRegionShown} />
  ))
}

export function TopPlayers({ filters, ...body }: TopPlayersProps) {
  // the leaderboard reads the same address, so it opens on the board picked here
  const viewAll = (
    <Link
      from="/"
      to="/leaderboard"
      search={(previous) => ({ mode: previous.mode, region: previous.region })}
      className={viewAllStyle}
    >
      View all
    </Link>
  )

  return (
    <section className="min-w-0">
      <SectionHeader
        title="Top players"
        action={
          <div className="flex w-full items-center justify-between gap-5 sm:w-auto sm:justify-end">
            {filters}
            {viewAll}
          </div>
        }
      />
      <TopTable head={<TopPlayersHead isTeams={body.isTeams} />}>
        <TableBody {...body} />
      </TopTable>
    </section>
  )
}

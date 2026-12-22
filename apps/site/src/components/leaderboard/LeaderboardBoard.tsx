import type { ReactNode } from 'react'
import { RankingPager } from '../RankingPager'
import { wideRankingPageStyle } from '../rankings-layout'
import type { BoardTableProps } from './BoardTable'
import { BoardTable } from './BoardTable'
import { lastLeaderboardPage } from './leaderboard-search'
import { RankingTitle } from './RankingTitle'

type LeaderboardBoardProps = BoardTableProps & { controls: ReactNode; onPage: (page: number) => void }

export function LeaderboardBoard({ controls, onPage, ...table }: LeaderboardBoardProps) {
  const { board, page } = table

  return (
    <div className={wideRankingPageStyle}>
      <RankingTitle title="Leaderboards" other="guilds" />
      {controls}
      <BoardTable {...table} />
      {board && (
        <RankingPager
          label="Leaderboard"
          page={page}
          totalRows={board.totalRows}
          pageSize={board.pageSize}
          lastPage={lastLeaderboardPage}
          onPage={onPage}
        />
      )}
    </div>
  )
}

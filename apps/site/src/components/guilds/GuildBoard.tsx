import type { ReactNode } from 'react'
import { RankingTitle } from '../leaderboard/RankingTitle'
import { RankingPager } from '../RankingPager'
import { wideRankingPageStyle } from '../rankings-layout'
import type { GuildTableProps } from './GuildTable'
import { GuildTable } from './GuildTable'
import { guildBoardPageSize, lastGuildBoardPage } from './guild-board-search'

type GuildBoardProps = GuildTableProps & { controls: ReactNode; onPage: (page: number) => void }

export function GuildBoard({ controls, onPage, ...table }: GuildBoardProps) {
  const { board, page } = table

  return (
    <div className={wideRankingPageStyle}>
      <RankingTitle page="guilds" />
      {controls}
      <GuildTable {...table} />
      {board && (
        <RankingPager
          label="Guilds"
          page={page}
          totalRows={board.guilds}
          pageSize={guildBoardPageSize}
          lastPage={lastGuildBoardPage}
          onPage={onPage}
        />
      )}
    </div>
  )
}

import { useMemo } from 'react'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { PlayerName } from './PlayerName'
import { StatSection } from './StatSection'
import { StockCard } from './StockCard'
import { readStockEnds } from './stock-ends'

type PlayerStocksProps = { matchPlayer: MatchPlayer; story: MatchStory; replay: MatchReplay | null; isTeam: boolean }

function PlayerStocks({ matchPlayer, story, replay, isTeam }: PlayerStocksProps) {
  const ends = useMemo(() => readStockEnds(matchPlayer, story), [matchPlayer, story])

  return (
    <div className={isTeam ? '' : 'grid grid-cols-[10.5rem_minmax(0,1fr)] gap-x-10 max-xl:grid-cols-1'}>
      <h3 className={isTeam ? 'mb-3' : 'max-xl:mb-3'}>
        <PlayerName player={matchPlayer.player} isLarge={!isTeam} />
      </h3>
      <div className="grid min-w-0 grid-cols-3 gap-x-5 gap-y-7 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-4">
        {ends.map((end) => (
          <StockCard key={end.stock.index} end={end} story={story} replay={replay} isTeam={isTeam} />
        ))}
      </div>
    </div>
  )
}

type StocksSectionProps = { story: MatchStory; players: MatchPlayer[]; replay: MatchReplay | null }

// each player's stocks in a row, with what every one of them died to. two teams stand side by side
export function StocksSection({ story, players, replay }: StocksSectionProps) {
  const isTeam = players.length > 2

  return (
    <StatSection id="stocks" title="Stocks">
      {/* a team is a column, and both teams' rows line up */}
      <div className={`grid gap-y-10 ${isTeam ? 'gap-x-14 xl:grid-flow-col xl:grid-cols-2 xl:grid-rows-2' : ''}`}>
        {players.map((player) => (
          <PlayerStocks key={player.slot} matchPlayer={player} story={story} replay={replay} isTeam={isTeam} />
        ))}
      </div>
    </StatSection>
  )
}

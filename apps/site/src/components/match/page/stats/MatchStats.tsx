import { memo } from 'react'
import type { MatchPlayer } from '../../match-players'
import { DodgesSection } from '../below/DodgesSection'
import type { MatchStory } from '../match-story'
import { MovementSection } from '../movement/MovementSection'
import { MatchOverview } from '../overview/MatchOverview'
import type { MatchReplay } from '../replay/match-replay'
import { StocksSection } from '../stocks/StocksSection'
import { PlayerBar } from './PlayerBar'

type MatchStatsProps = {
  players: MatchPlayer[]
  picked: MatchPlayer
  onPick: (slot: number) => void
  story: MatchStory
  replay: MatchReplay | null
}

// what the match says: first everybody side by side, then one player at a time
export const MatchStats = memo(function MatchStats({ players, picked, onPick, story, replay }: MatchStatsProps) {
  return (
    <>
      <MatchOverview story={story} players={players} replay={replay} />
      <div className="[&>section:nth-child(2)]:border-t-0">
        <PlayerBar players={players} picked={picked} onPick={onPick} />
        <StocksSection key={picked.slot} story={story} replay={replay} picked={picked} />
        <DodgesSection key={`dodges ${picked.slot}`} story={story} replay={replay} picked={picked} />
        <MovementSection story={story} players={players} picked={picked} replay={replay} />
      </div>
    </>
  )
})

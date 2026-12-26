import { memo } from 'react'
import type { MatchPlayer } from '../../match-players'
import { MovesTrade } from '../improve/MovesTrade'
import { StocksSection } from '../improve/StocksSection'
import type { Way } from '../improve/ways'
import type { MatchStory } from '../match-story'
import { MatchOverview } from '../overview/MatchOverview'
import { PlayerReview } from '../player/PlayerReview'
import type { MatchReplay } from '../replay/match-replay'
import { PlayerBar } from './PlayerBar'

type MatchStatsProps = {
  players: MatchPlayer[]
  picked: MatchPlayer
  onPick: (slot: number) => void
  story: MatchStory
  replay: MatchReplay | null
  way: Way
}

// what the match says, one question a section: first everybody side by side, then one player at a time
export const MatchStats = memo(function MatchStats({ players, picked, onPick, story, replay, way }: MatchStatsProps) {
  return (
    <>
      <MatchOverview story={story} players={players} replay={replay} />
      {way === '1' ? null : (
        <div className="[&>section:nth-child(2)]:border-t-0">
          <PlayerBar players={players} picked={picked} onPick={onPick} />
          {way === 'now' ? <PlayerReview key={picked.slot} story={story} replay={replay} picked={picked} /> : null}
          {way === '2' || way === '4' ? (
            <StocksSection key={picked.slot} story={story} replay={replay} picked={picked} />
          ) : null}
          {way === '3' ? <MovesTrade key={picked.slot} story={story} replay={replay} picked={picked} /> : null}
        </div>
      )}
    </>
  )
})

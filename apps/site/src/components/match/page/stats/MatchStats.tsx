import type { MatchInsights } from '@brawltome/contracts'
import { memo } from 'react'
import { usePickedPlayer } from '../../use-picked-player'
import type { MatchStory } from '../match-story'
import { FixSection } from '../player/FixSection'
import { WorkedSection } from '../player/WorkedSection'
import type { MatchReplay } from '../replay/match-replay'
import { KosSection } from './KosSection'
import { NumbersSection } from './NumbersSection'
import { PlayerBar } from './PlayerBar'
import { TeamDamageSection } from './TeamDamageSection'

type MatchStatsProps = { insights: MatchInsights; story: MatchStory; replay: MatchReplay | null }

// what the match says, one question a section: first everybody side by side, then one player at a time
export const MatchStats = memo(function MatchStats({ insights, story, replay }: MatchStatsProps) {
  const { players, picked, pick } = usePickedPlayer(insights)

  if (!picked) {
    return null
  }

  return (
    <>
      <NumbersSection story={story} players={players} />
      <KosSection story={story} replay={replay} />
      {players.length > 2 ? <TeamDamageSection story={story} players={players} replay={replay} /> : null}
      <div className="[&>section:nth-child(2)]:border-t-0">
        <PlayerBar players={players} picked={picked} onPick={pick} />
        <FixSection key={`fix-${picked.slot}`} story={story} replay={replay} picked={picked} />
        <WorkedSection key={`worked-${picked.slot}`} story={story} replay={replay} picked={picked} />
      </div>
    </>
  )
})

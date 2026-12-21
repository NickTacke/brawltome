import type { MatchInsights } from '@brawltome/contracts'
import { memo } from 'react'
import { usePickedPlayer } from '../../use-picked-player'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { FixSection } from './FixSection'
import { KillChancesSection } from './KillChancesSection'
import { NumbersSection } from './NumbersSection'
import { OpeningsSection } from './OpeningsSection'
import { PlayerBar } from './PlayerBar'
import { StocksSection } from './StocksSection'
import { StringsSection } from './StringsSection'
import { TeamDamageSection } from './TeamDamageSection'
import { WeaponsSection } from './WeaponsSection'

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
      <StocksSection story={story} players={players} replay={replay} />
      <KillChancesSection story={story} players={players} replay={replay} />
      {players.length > 2 ? <TeamDamageSection story={story} players={players} replay={replay} /> : null}
      <div className="[&>section:nth-child(2)]:border-t-0">
        <PlayerBar players={players} picked={picked} onPick={pick} />
        <OpeningsSection story={story} players={players} picked={picked} />
        <StringsSection story={story} replay={replay} picked={picked} />
        <WeaponsSection story={story} replay={replay} picked={picked} />
        <FixSection story={story} replay={replay} picked={picked} />
      </div>
    </>
  )
})

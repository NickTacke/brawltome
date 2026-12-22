import type { MatchInsights } from '@brawltome/contracts'
import { memo, useMemo } from 'react'
import { matchPlayersOf } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { KillChancesSection } from './KillChancesSection'
import { NumbersSection } from './NumbersSection'
import { StocksSection } from './StocksSection'
import { TeamDamageSection } from './TeamDamageSection'

type MatchStatsProps = { insights: MatchInsights; story: MatchStory; replay: MatchReplay | null }

// what the match says, below its replay
export const MatchStats = memo(function MatchStats({ insights, story, replay }: MatchStatsProps) {
  const players = useMemo(() => matchPlayersOf(insights), [insights])

  return (
    <>
      <NumbersSection story={story} players={players} />
      <StocksSection story={story} players={players} replay={replay} />
      <KillChancesSection story={story} players={players} replay={replay} />
      {players.length > 2 ? <TeamDamageSection story={story} players={players} replay={replay} /> : null}
    </>
  )
})

import type { MatchInsights } from '@brawltome/contracts'
import { memo, useMemo } from 'react'
import { matchPlayersOf } from '../../match-players'
import type { MatchStory } from '../match-story'
import { NumbersSection } from './NumbersSection'

type MatchStatsProps = { insights: MatchInsights; story: MatchStory }

// what the match says, below its replay
export const MatchStats = memo(function MatchStats({ insights, story }: MatchStatsProps) {
  const players = useMemo(() => matchPlayersOf(insights), [insights])

  return <NumbersSection story={story} players={players} />
})

import { useMemo } from 'react'
import { formatDamage } from '../../match-format'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory, StoryMoment } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import type { FindingGroup } from './FindingBoard'
import { FindingBoard } from './FindingBoard'
import { readFixes } from './fixes'
import { MovesSection } from './MovesSection'
import { countOpenings, damageOf, momentsLostBy, momentsWonBy } from './own-moments'
import { readWins } from './wins'

// neutral in one line: how often it went one way, and what an opening gave
function summaryOf(moments: StoryMoment[]): string | null {
  if (moments.length === 0) {
    return null
  }

  const each = `${formatDamage(damageOf(moments) / moments.length)} damage`

  return `${countOpenings(moments.length)}, ${moments.length > 1 ? `${each} each` : each}`
}

function readGroups(story: MatchStory, { slot, player }: MatchPlayer): FindingGroup[] {
  return [
    {
      id: 'fix',
      title: 'What to fix',
      summary: summaryOf(momentsLostBy(story, slot)),
      findings: readFixes(story, player),
      empty: 'Never got hit',
    },
    {
      id: 'worked',
      title: 'What worked',
      summary: summaryOf(momentsWonBy(story, slot)),
      findings: readWins(story, slot),
      empty: 'Nothing landed',
    },
  ]
}

type PlayerReviewProps = { story: MatchStory; replay: MatchReplay | null; picked: MatchPlayer }

// one player's match as one story: how they got hit, how they got in, and what their hands did
export function PlayerReview({ story, replay, picked }: PlayerReviewProps) {
  const groups = useMemo(() => readGroups(story, picked), [story, picked])
  const { slot, player } = picked

  return (
    <>
      <FindingBoard groups={groups} slot={slot} story={story} replay={replay} />
      <MovesSection story={story} replay={replay} player={player} />
    </>
  )
}

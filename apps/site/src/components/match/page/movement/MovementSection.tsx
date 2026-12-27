import { useMemo } from 'react'
import type { MatchPlayer } from '../../match-players'
import type { MatchStory } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { StatSection } from '../stats/StatSection'
import { MeasureSwitch } from './MeasureSwitch'
import { MoveTable } from './MoveTable'
import { isEvenPlay, readMovement } from './movement'
import { useMoveMeasure } from './use-move-measure'

type MovementSectionProps = {
  story: MatchStory
  players: MatchPlayer[]
  picked: MatchPlayer
  replay: MatchReplay | null
}

// how everybody moved: how often they jumped, dashed, fell fast, dodged and cancelled gravity. more is not better,
// so nobody is marked
export function MovementSection({ story, players, picked, replay }: MovementSectionProps) {
  const movement = useMemo(() => readMovement(story, players, replay), [story, players, replay])
  const { measure, pick } = useMoveMeasure(isEvenPlay(movement))

  return (
    <StatSection id="movement" title="Movement" aside={<MeasureSwitch measure={measure} onPick={pick} />}>
      <MoveTable movement={movement} measure={measure} picked={picked} />
    </StatSection>
  )
}

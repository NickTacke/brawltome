import type { Rect, ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import type { MatchStory } from '../match-story'
import type { KoExit } from './ko-exits'
import { readKoExits } from './ko-exits'

// the match's replay once it has arrived: what every picture on the page is read from
export type MatchReplay = {
  source: ReplayTimelineInput
  timeline: Timeline
  exits: KoExit[]
}

// the box a player is out past; a level without blast lines ends where its camera does
function blastOf({ stage }: Timeline): Rect | null {
  return stage?.blastZones ?? stage?.cameraBounds ?? null
}

export function readMatchReplay(
  story: MatchStory,
  source: ReplayTimelineInput | null,
  timeline: Timeline | null,
): MatchReplay | null {
  if (!source || !timeline) {
    return null
  }

  const blast = blastOf(timeline)

  return { source, timeline, exits: blast ? readKoExits(story.kos, timeline, source, blast) : [] }
}

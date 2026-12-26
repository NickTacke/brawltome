import type { MatchStory, StoryMoment } from '../match-story'
import { hardestFirst, momentsWonBy } from './own-moments'
import type { Situation } from './situation'
import { situationOf } from './situation'

// what the enemy was committed to when the player got in
const titles: Record<Situation, string> = {
  attacking: 'Punished their attack',
  air: 'Caught in the air',
  ground: 'Caught on the ground',
  landing: 'Caught landing',
  dodging: 'Read their dodge',
  throw: 'Throw hit',
}

type WayIn = {
  situation: Situation
  title: string
  // the hardest first
  moments: StoryMoment[]
}

// how a player got in, by what the enemy was doing, the most frequent way first
export function readWaysIn(story: MatchStory, slot: number): WayIn[] {
  const bySituation = new Map<Situation, StoryMoment[]>()

  for (const moment of hardestFirst(momentsWonBy(story, slot))) {
    if (moment.lead) {
      const situation = situationOf(moment.lead)

      bySituation.set(situation, [...(bySituation.get(situation) ?? []), moment])
    }
  }

  const ways = [...bySituation].map(([situation, moments]) => ({ situation, title: titles[situation], moments }))

  return ways.toSorted((left, right) => right.moments.length - left.moments.length)
}

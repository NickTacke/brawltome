import type { MatchStory, StoryKo } from '../match-story'
import { shareOf } from './timeline-place'

// where a KO stands on the seek line, as a share of the match, and how many faces it moves on to clear the one before
export type KoPlace = { ko: StoryKo; at: number; nudge: number }

// two KOs nearer than this would cover each other on a desk
const leastGap = 0.016

export function koPlacesOf({ kos, durationMs }: MatchStory): KoPlace[] {
  const places: KoPlace[] = []

  for (const ko of kos) {
    const at = shareOf(ko.timeMs, durationMs)
    const before = places.at(-1)
    const isCovered = before !== undefined && at - before.at < leastGap

    places.push({ ko, at, nudge: isCovered ? before.nudge + 1 : 0 })
  }

  return places
}

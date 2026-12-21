import type { HabitMoment } from '@brawltome/contracts'
import type { MatchStory, StoryOpening } from '../match-story'

// a punish begins this soon after the habit it punished, or is already going on, a moment's rounding included
const roundingMs = 100
const latestMs = 3000

// what a habit was punished with, and when its first hit landed after the habit
type HabitPunish = { opening: StoryOpening | null; hitMs: number }

export function punishOf({ timeMs }: HabitMoment, story: MatchStory, slot: number): HabitPunish {
  const opening = story.openings.find(
    ({ target, startMs, endMs }) => target === slot && endMs >= timeMs - roundingMs && startMs <= timeMs + latestMs,
  )

  if (!opening) {
    return { opening: null, hitMs: timeMs }
  }

  const hits = opening.hits.map(({ offsetMs }) => opening.startMs + offsetMs)

  return { opening, hitMs: hits.find((hitMs) => hitMs >= timeMs - roundingMs) ?? timeMs }
}

import type { HabitMoment } from '@brawltome/contracts'
import type { MatchStory, StoryOpening } from '../match-story'

// a hit on the very moment of the habit is one after it
const roundingMs = 100

// what a habit was punished with, and when its first hit landed after the habit
type HabitPunish = { opening: StoryOpening | null; hitMs: number }

// the insights name the punish a habit led to by its first hit. two enemies can begin one on the same step, and its
// damage tells those apart
export function punishOf({ timeMs, costStep, costDamage }: HabitMoment, story: MatchStory, slot: number): HabitPunish {
  const named = story.openings.filter(({ target, startStep }) => target === slot && startStep === costStep)
  const opening = named.find(({ damage }) => damage === costDamage) ?? named[0]

  if (!opening) {
    return { opening: null, hitMs: timeMs }
  }

  const hits = opening.hits.map(({ offsetMs }) => opening.startMs + offsetMs)

  return { opening, hitMs: hits.find((hitMs) => hitMs >= timeMs - roundingMs) ?? timeMs }
}

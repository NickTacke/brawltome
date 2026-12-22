import type { Stock } from '@brawltome/contracts'
import type { MatchStory, StoryOpening } from '../match-story'
import { koAfter } from '../match-story'

// from here on the game draws a player's damage in red, the insights' own mark for a kill chance
export const killDamage = 150

// the openings on a stock already past kill range that didn't take it
export function livedChancesOf(story: MatchStory, { slot, startMs, endMs }: Stock): StoryOpening[] {
  return story.openings.filter(
    (opening) =>
      opening.target === slot &&
      opening.damageFrom >= killDamage &&
      opening.startMs >= startMs &&
      opening.startMs < endMs &&
      koAfter(story, opening) === null,
  )
}

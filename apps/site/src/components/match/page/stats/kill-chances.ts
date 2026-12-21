import type { MatchStory, StoryKo, StoryOpening } from '../match-story'

// from here on the game draws a player's damage in red, the insights' own mark for a kill chance
export const killDamage = 150

// an opening on someone already past kill range, as the insights count them: it took the stock, or they lived
export type KillChance = { opening: StoryOpening; ko: StoryKo | null }

export function readKillChances(story: MatchStory): KillChance[] {
  return story.openings
    .filter((opening) => opening.damageFrom >= killDamage)
    .map((opening) => ({ opening, ko: story.kos.find((ko) => ko.opening?.index === opening.index) ?? null }))
}

export type ChanceCount = { chances: number; taken: number }

export function chanceCountOf(chances: KillChance[]): ChanceCount {
  return { chances: chances.length, taken: chances.filter(({ ko }) => ko !== null).length }
}

// the stocks a player took with an opening that began before kill range, so with no chance counted for it
export function earlyKosOf(story: MatchStory, slot: number): number {
  return story.kos.filter(({ killer, opening }) => killer === slot && opening && opening.damageFrom < killDamage).length
}

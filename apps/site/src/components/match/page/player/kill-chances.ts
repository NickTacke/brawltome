import type { MatchStory, StoryMoment } from '../match-story'
import { koAfter } from '../match-story'
import { momentsWonBy } from './own-moments'

// from here on the game draws a player's damage in red, and a strong hit takes the stock
const redFromDamage = 150

export type KillChances = { all: StoryMoment[]; missed: StoryMoment[] }

// a player's openings on an enemy in the red, and the ones of them that took no stock
export function killChancesOf(story: MatchStory, slot: number): KillChances {
  const openingOf = ({ key }: StoryMoment) => story.openings.find(({ index }) => `punish-${index}` === key)

  const all = momentsWonBy(story, slot).filter((moment) => (openingOf(moment)?.damageFrom ?? 0) >= redFromDamage)

  const missed = all.filter((moment) => {
    const opening = openingOf(moment)

    return moment.ko === null && (!opening || koAfter(story, opening) === null)
  })

  return { all, missed }
}

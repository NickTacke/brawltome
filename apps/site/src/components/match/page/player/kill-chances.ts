import type { MatchStory, StoryMoment } from '../match-story'
import { koAfter } from '../match-story'
import { momentsWonBy } from './own-moments'

// from here on the game draws a player's damage in red, and a strong hit takes the stock
const redFromDamage = 150
// a thrown weapon does next to nothing, and takes no stock by itself
const smallestChance = 5

type KillChances = { all: StoryMoment[]; missed: StoryMoment[] }

// a player's openings on an enemy in the red, and the ones of them that took no stock
export function killChancesOf(story: MatchStory, slot: number): KillChances {
  const chances = momentsWonBy(story, slot).flatMap((moment) => {
    const opening = story.openings.find(({ index }) => `punish-${index}` === moment.key)

    const isStrong = moment.damage >= smallestChance || moment.ko !== null

    return opening && isStrong && opening.damageFrom >= redFromDamage ? [{ moment, opening }] : []
  })

  const missed = chances.filter(({ moment, opening }) => moment.ko === null && koAfter(story, opening) === null)

  return { all: chances.map(({ moment }) => moment), missed: missed.map(({ moment }) => moment) }
}

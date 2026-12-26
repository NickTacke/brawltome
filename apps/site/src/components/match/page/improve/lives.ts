import type { Stock } from '@brawltome/contracts'
import type { MatchStory, StoryMoment } from '../match-story'
import { momentsLostBy, momentsWonBy } from '../player/own-moments'

// one stock of a player from their spawn to their KO: what hit them, and what they landed meanwhile
export type Life = {
  number: number
  stock: Stock
  lost: StoryMoment[]
  won: StoryMoment[]
  // the KO, also one that no opening led to
  end: StoryMoment | null
}

function isIn({ startMs, endMs }: Stock, moment: StoryMoment): boolean {
  return moment.startMs >= startMs && moment.startMs <= endMs
}

export function readLives(story: MatchStory, slot: number): Life[] {
  const lost = momentsLostBy(story, slot)
  const won = momentsWonBy(story, slot)
  const outs = story.moments.filter(({ victim, ko }) => victim === slot && ko !== null)

  return story.stocks
    .filter((stock) => stock.slot === slot)
    .toSorted((left, right) => left.index - right.index)
    .map((stock) => ({
      number: stock.index + 1,
      stock,
      lost: lost.filter((moment) => isIn(stock, moment)),
      won: won.filter((moment) => isIn(stock, moment)),
      end: outs.find((moment) => isIn(stock, moment)) ?? null,
    }))
}

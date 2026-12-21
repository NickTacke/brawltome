import type { MatchStory, StorySide } from '../match-story'

export type Score = { won: number; lost: number }

function stocksLostBy(story: MatchStory, side: StorySide): number {
  return story.kos.filter((ko) => side.players.some((player) => player.slot === ko.victim)).length
}

// the stocks each side took, the winners' first. null when the replay doesn't say who won
export function scoreOf(story: MatchStory): Score | null {
  const winners = story.sides.find((side) => side.isWinner)

  if (!winners || story.sides.length < 2) {
    return null
  }

  const taken = story.sides
    .filter((side) => side !== winners)
    .reduce((total, side) => total + stocksLostBy(story, side), 0)

  return { won: taken, lost: stocksLostBy(story, winners) }
}

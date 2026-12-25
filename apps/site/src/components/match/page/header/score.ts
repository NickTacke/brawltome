import { isTimed } from '../../places'
import type { MatchStory, StorySide } from '../match-story'

// both sides win a draw, so neither number stands out
export type Score = { won: number; lost: number; isDraw: boolean }

function stocksLostBy(story: MatchStory, side: StorySide): number {
  return story.kos.filter((ko) => side.players.some((player) => player.slot === ko.victim)).length
}

function stocksLeftOf({ players }: StorySide): number {
  return players.reduce((total, { stocksLeft }) => total + stocksLeft, 0)
}

// a match of more than two sides goes by its places, and so does a timed one, whose points stand in the replay's corner
export function hasStandings(story: MatchStory): boolean {
  return story.sides.length > 2 || isTimed(story)
}

// the stocks each of two sides took, the winners' first. uneven sides don't have as many stocks to take, so theirs are
// the ones they have left. null for a match that shows its places, and when the replay doesn't say who won
export function scoreOf(story: MatchStory): Score | null {
  const [winners, losers] = story.sides

  if (!winners?.isWinner || !losers || hasStandings(story)) {
    return null
  }

  const isDraw = losers.isWinner

  if (winners.players.length !== losers.players.length) {
    return { won: stocksLeftOf(winners), lost: stocksLeftOf(losers), isDraw }
  }

  return { won: stocksLostBy(story, losers), lost: stocksLostBy(story, winners), isDraw }
}

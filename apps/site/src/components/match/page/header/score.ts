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

function pointsOf({ players }: StorySide): number {
  return players.reduce((total, { score }) => total + (score ?? 0), 0)
}

// the stocks each of two sides took, or a timed match's points, the winners' first. uneven sides don't have as many
// stocks to take, so theirs are the ones they have left. null when the replay
// doesn't say who won
export function scoreOf(story: MatchStory): Score | null {
  const [winners, losers] = story.sides

  if (!winners?.isWinner || !losers || story.sides.length > 2) {
    return null
  }

  const isDraw = losers.isWinner

  if (isTimed(story)) {
    return { won: pointsOf(winners), lost: pointsOf(losers), isDraw }
  }

  if (winners.players.length !== losers.players.length) {
    return { won: stocksLeftOf(winners), lost: stocksLeftOf(losers), isDraw }
  }

  return { won: stocksLostBy(story, losers), lost: stocksLostBy(story, winners), isDraw }
}

// what stands beside each side when there are more than two: its points in a timed match, its place in any other
export function figureOf(story: MatchStory, side: StorySide): number {
  return isTimed(story) ? pointsOf(side) : side.place
}

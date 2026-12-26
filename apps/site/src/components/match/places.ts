import type { InsightSummary, SummaryPlayer } from '@brawltome/contracts'

// how a side did: a timed match goes by score, a stock match by the stocks left and, once out, by when that was
type Standing = { side: number; isWinner: boolean; score: number; stocksLeft: number; outMs: number }

export type PlacedSide = { side: number; place: number; players: SummaryPlayer[] }

function lastFallOf({ kos }: InsightSummary, { slot }: SummaryPlayer): number {
  return kos.findLast(({ victim }) => victim === slot)?.timeMs ?? 0
}

// a side is out with its last player, and one still in at the end outlasted everybody who is
function outMsOf(summary: InsightSummary, players: SummaryPlayer[]): number {
  const isIn = players.some(({ stocksLeft }) => stocksLeft > 0)

  return isIn ? Number.POSITIVE_INFINITY : Math.max(...players.map((player) => lastFallOf(summary, player)))
}

function standingOf(summary: InsightSummary, side: number, players: SummaryPlayer[]): Standing {
  const totalOf = (valueOf: (player: SummaryPlayer) => number) =>
    players.reduce((total, player) => total + valueOf(player), 0)

  return {
    side,
    isWinner: players.some(({ isWinner }) => isWinner),
    score: totalOf(({ score }) => score ?? 0),
    stocksLeft: totalOf(({ stocksLeft }) => stocksLeft),
    outMs: outMsOf(summary, players),
  }
}

export function isTimed({ players }: Pick<InsightSummary, 'players'>): boolean {
  return players.length > 0 && players.every(({ score }) => score !== null)
}

// below zero when the left side did better, zero when they share a place
function compareStandings(left: Standing, right: Standing, isScored: boolean): number {
  if (left.isWinner !== right.isWinner) {
    return left.isWinner ? -1 : 1
  }

  if (isScored) {
    return right.score - left.score
  }

  if (left.outMs !== right.outMs) {
    return left.outMs > right.outMs ? -1 : 1
  }

  return Number.isFinite(left.outMs) ? 0 : right.stocksLeft - left.stocksLeft
}

// the sides of a match from the first place down. teammates share theirs, and so do sides that are even
export function placedSidesOf(summary: InsightSummary): PlacedSide[] {
  const isScored = isTimed(summary)
  const sides = [...new Set(summary.players.map(({ side }) => side))].sort((left, right) => left - right)

  const entries = sides.map((side) => {
    const players = summary.players
      .filter((player) => player.side === side)
      .sort((left, right) => left.slot - right.slot)

    return { side, players, standing: standingOf(summary, side, players) }
  })

  return entries
    .toSorted((left, right) => compareStandings(left.standing, right.standing, isScored))
    .map(({ side, players, standing }) => {
      const isBetter = (other: { standing: Standing }) => compareStandings(other.standing, standing, isScored) < 0

      return { side, players, place: 1 + entries.filter(isBetter).length }
    })
}

// everybody in the order the match page has them
export function playersInOrder(summary: InsightSummary): SummaryPlayer[] {
  return placedSidesOf(summary).flatMap(({ players }) => players)
}

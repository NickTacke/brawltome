import type { ReplayDataContract, ReplayEnding } from '@brawltome/contracts'

// who won a stored match, from the players' own lines. a stock match goes to the side with the most
// stocks left, the rule the match page's insights use; a timed match to the side that scored most, since every timed
// line has its score

// startingStocks: a player's own number, which a custom room can set apart from the match's. null for a match read
// before it was kept, whose players count from the match's
export type ResultLine = {
  slot: number
  team: number
  deaths: number
  score: number | null
  startingStocks: number | null
}

// the team in a team match, the player's own slot otherwise
export function sideOf(line: ResultLine, hasTeams: boolean): number {
  return hasTeams ? line.team : line.slot
}

function stocksLeftOf(line: ResultLine, stocks: number | null): number {
  return (line.startingStocks ?? stocks ?? 0) - line.deaths
}

function isTimed(lines: ResultLine[]): boolean {
  return lines.length > 0 && lines.every((line) => line.score !== null)
}

// a tie leaves more than one side winning
export function winningSlots(lines: ResultLine[], hasTeams: boolean, stocks: number | null): Set<number> {
  const isTimedMatch = isTimed(lines)
  const totals = new Map<number, number>()

  for (const line of lines) {
    const side = sideOf(line, hasTeams)
    const amount = isTimedMatch ? (line.score ?? 0) : stocksLeftOf(line, stocks)

    totals.set(side, (totals.get(side) ?? 0) + amount)
  }

  const best = Math.max(...totals.values())
  const winners = lines.filter((line) => totals.get(sideOf(line, hasTeams)) === best)

  return new Set(winners.map((line) => line.slot))
}

// played out when every side but one lost its last stock. a stock match that ended before that was cut short: a
// player left, or the clock ran out. a line with no stock count is a timed match
export function endingOf(lines: ResultLine[], hasTeams: boolean, stocks: number | null): ReplayEnding {
  if (stocks === null || isTimed(lines)) {
    return 'time'
  }

  // counted per side, since a player who is out can take a stock from a teammate and fall more often than they had
  // stocks
  const stocksLeftBySide = new Map<number, number>()

  for (const line of lines) {
    const side = sideOf(line, hasTeams)

    stocksLeftBySide.set(side, (stocksLeftBySide.get(side) ?? 0) + stocksLeftOf(line, stocks))
  }

  const sidesLeft = [...stocksLeftBySide.values()].filter((stocksLeft) => stocksLeft > 0)

  return sidesLeft.length <= 1 ? 'stocks' : 'cut-short'
}

// a tie is a draw: no winning side and no winning slots
export function resultOf(
  lines: ResultLine[],
  hasTeams: boolean,
  stocks: number | null,
): ReplayDataContract['match']['result'] {
  const winnerSlots = winningSlots(lines, hasTeams, stocks)
  const winners = lines.filter((line) => winnerSlots.has(line.slot))
  const winningSides = [...new Set(winners.map((line) => sideOf(line, hasTeams)))]
  const endedBy = endingOf(lines, hasTeams, stocks)

  if (winningSides.length !== 1) {
    return { winningSide: null, winningSlots: [], endedBy }
  }

  const winningSlotList = winners.map((line) => line.slot).sort((left, right) => left - right)

  return { winningSide: winningSides[0] ?? null, winningSlots: winningSlotList, endedBy }
}

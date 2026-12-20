import type { ReplayDataContract, ReplayEnding } from '@brawltome/contracts'

// who won a stored match, from the players' own lines. a stock match goes to the side that fell least, the rule the
// match page's insights use; a timed match to the side that scored most, since every timed line has its score

export type ResultLine = { slot: number; team: number; deaths: number; score: number | null }

// the team in a team match, the player's own slot otherwise
export function sideOf(line: ResultLine, hasTeams: boolean): number {
  return hasTeams ? line.team : line.slot
}

function isTimed(lines: ResultLine[]): boolean {
  return lines.length > 0 && lines.every((line) => line.score !== null)
}

// a tie leaves more than one side winning
export function winningSlots(lines: ResultLine[], hasTeams: boolean): Set<number> {
  const isTimedMatch = isTimed(lines)
  const totals = new Map<number, number>()

  for (const line of lines) {
    const side = sideOf(line, hasTeams)
    const amount = isTimedMatch ? (line.score ?? 0) : line.deaths

    totals.set(side, (totals.get(side) ?? 0) + amount)
  }

  const values = [...totals.values()]
  const best = isTimedMatch ? Math.max(...values) : Math.min(...values)

  const winners = lines.filter((line) => totals.get(sideOf(line, hasTeams)) === best)

  return new Set(winners.map((line) => line.slot))
}

// played out when every side but one lost its last stock. a stock match that ended before that was cut short: a
// player left, or the clock ran out. a line with no stock count is a timed match
export function endingOf(lines: ResultLine[], hasTeams: boolean, stocks: number | null): ReplayEnding {
  if (stocks === null || isTimed(lines)) {
    return 'time'
  }

  const isOutBySide = new Map<number, boolean>()

  for (const line of lines) {
    const side = sideOf(line, hasTeams)

    isOutBySide.set(side, (isOutBySide.get(side) ?? true) && line.deaths >= stocks)
  }

  const sidesLeft = [...isOutBySide.values()].filter((isOut) => !isOut).length

  return sidesLeft <= 1 ? 'stocks' : 'cut-short'
}

// a tie is a draw: no winning side and no winning slots
export function resultOf(
  lines: ResultLine[],
  hasTeams: boolean,
  stocks: number | null,
): ReplayDataContract['match']['result'] {
  const winnerSlots = winningSlots(lines, hasTeams)
  const winners = lines.filter((line) => winnerSlots.has(line.slot))
  const winningSides = [...new Set(winners.map((line) => sideOf(line, hasTeams)))]
  const endedBy = endingOf(lines, hasTeams, stocks)

  if (winningSides.length !== 1) {
    return { winningSide: null, winningSlots: [], endedBy }
  }

  const winningSlotList = winners.map((line) => line.slot).sort((left, right) => left - right)

  return { winningSide: winningSides[0] ?? null, winningSlots: winningSlotList, endedBy }
}

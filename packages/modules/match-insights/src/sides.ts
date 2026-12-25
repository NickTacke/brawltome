import type { MatchRecord } from './record'
import { sideOf, statsOf } from './record'

// who won: the side with the most stocks left, as the game's own score is missing from stock matches. a timed match
// goes to the side that scored most

function isScored(record: MatchRecord): boolean {
  return record.players.every((player) => statsOf(record, player.slot).Score !== undefined)
}

function totalBySide(record: MatchRecord, valueOf: (slot: number) => number): Map<number, number> {
  const totals = new Map<number, number>()

  for (const { slot } of record.players) {
    const side = sideOf(record, slot)

    totals.set(side, (totals.get(side) ?? 0) + valueOf(slot))
  }

  return totals
}

// a tie leaves more than one side winning
export function winningSides(record: MatchRecord): Set<number> {
  const isTimed = isScored(record)
  const stocks = record.line.match.rules.stocks ?? 0

  const totals = totalBySide(record, (slot) => {
    const { Score, Deaths } = statsOf(record, slot)

    return isTimed ? (Score ?? 0) : stocks - Deaths
  })

  const best = Math.max(...totals.values())

  return new Set([...totals].filter(([, total]) => total === best).map(([side]) => side))
}

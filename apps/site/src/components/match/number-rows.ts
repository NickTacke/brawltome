import type { MatchPlayer } from './match-players'

// score and better let a table point out the leader; a row without them is only shown
export type NumberRow = {
  label: string
  value: (player: MatchPlayer) => string
  score?: (player: MatchPlayer) => number | null
  better?: 'high' | 'low'
}

export function leadersOf(row: NumberRow, players: MatchPlayer[]): Set<number> {
  const scored = players.map((player) => ({ slot: player.slot, score: row.score?.(player) ?? null }))
  const scores = scored.map((entry) => entry.score).filter((score): score is number => score !== null)

  if (!row.better || scores.length < 2 || new Set(scores).size === 1) {
    return new Set()
  }

  const best = row.better === 'high' ? Math.max(...scores) : Math.min(...scores)

  return new Set(scored.filter((entry) => entry.score === best).map((entry) => entry.slot))
}

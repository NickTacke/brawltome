import type { RowMatch, RowPlayer, RowResult, RowView } from './match-row-model'
import { entryOf, rowViewOf, sideOf } from './match-row-model'
import { outcomeFor } from './outcome'

// a match read through one player: their side first, how it ended for them, what each side dealt. read through nobody it
// has the winners first, and ended for no one
export type Line = {
  match: RowMatch
  view: RowView
  // null in a match that ended without a winner, and in one read through nobody
  result: RowResult | null
  lead: RowPlayer[]
  followed: RowPlayer | null
  others: RowPlayer[]
  leadDamage: number
  // null in a free for all, where the others aren't one side
  otherDamage: number | null
}

function damageOf(players: RowPlayer[]): number {
  return Math.round(players.reduce((sum, player) => sum + player.damageDealt, 0))
}

// read through nobody, everyone who won stands first. when that is all of them, or none, the first stands against the rest
function hasWinnersAndLosers(placed: RowPlayer[]): boolean {
  return placed.some((player) => player.isWinner) && placed.some((player) => !player.isWinner)
}

function sidesOf(match: RowMatch, view: RowView, playerId: number | null): Pick<Line, 'lead' | 'others'> {
  if (view.kind === 'versus') {
    return { lead: view.first, others: view.second }
  }

  const { placed } = view
  const first = entryOf(match, playerId) ?? placed[0]
  const isOnFirstSide = (player: RowPlayer) => first !== undefined && sideOf(match, player) === sideOf(match, first)

  const isLead =
    playerId === null && hasWinnersAndLosers(placed) ? (player: RowPlayer) => player.isWinner : isOnFirstSide

  return { lead: placed.filter(isLead), others: placed.filter((player) => !isLead(player)) }
}

export function lineOf(match: RowMatch, playerId: number | null): Line {
  const view = rowViewOf(match, playerId)
  const first = view.kind === 'versus' ? view.first[0] : view.placed[0]
  const followed = entryOf(match, playerId) ?? first ?? null
  const { lead, others } = sidesOf(match, view, playerId)

  return {
    match,
    view,
    result: outcomeFor(match, playerId),
    lead,
    followed,
    others,
    leadDamage: damageOf(lead),
    otherDamage: view.kind === 'versus' ? damageOf(others) : null,
  }
}

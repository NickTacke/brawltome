import type { ListMatch } from '../matches-model'
import type { RowPlayer, RowResult, RowView } from './match-row-model'
import { rowViewOf } from './match-row-model'
import { outcomeFor } from './outcome'

// a match read through one player: their side first, how it ended for them, what each side dealt
export type Line = {
  match: ListMatch
  view: RowView
  // null in a match that ended without a winner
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

function sidesOf(view: RowView, playerId: number): { lead: RowPlayer[]; others: RowPlayer[] } {
  if (view.kind === 'versus') {
    return { lead: view.first, others: view.second }
  }

  const followed = view.placed.find((player) => player.brawlhallaId === playerId) ?? view.placed[0]

  return { lead: followed ? [followed] : [], others: view.placed.filter((player) => player !== followed) }
}

export function lineOf(match: ListMatch, playerId: number): Line {
  const view = rowViewOf(match, playerId)
  const { lead, others } = sidesOf(view, playerId)

  return {
    match,
    view,
    result: outcomeFor(match, playerId),
    lead,
    followed: lead.find((player) => player.brawlhallaId === playerId) ?? lead[0] ?? null,
    others,
    leadDamage: damageOf(lead),
    otherDamage: view.kind === 'versus' ? damageOf(others) : null,
  }
}

import type { ListMatch } from '../matches-model'
import type { RowPlayer, RowResult, RowView } from './match-row-model'
import { entryOf, rowViewOf, sideOf } from './match-row-model'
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

function sidesOf(match: ListMatch, view: RowView, followed: RowPlayer | null): Pick<Line, 'lead' | 'others'> {
  if (view.kind === 'versus') {
    return { lead: view.first, others: view.second }
  }

  const isLead = (player: RowPlayer) => followed !== null && sideOf(match, player) === sideOf(match, followed)

  return { lead: view.placed.filter(isLead), others: view.placed.filter((player) => !isLead(player)) }
}

export function lineOf(match: ListMatch, playerId: number): Line {
  const view = rowViewOf(match, playerId)
  const first = view.kind === 'versus' ? view.first[0] : view.placed[0]
  const followed = entryOf(match, playerId) ?? first ?? null
  const { lead, others } = sidesOf(match, view, followed)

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

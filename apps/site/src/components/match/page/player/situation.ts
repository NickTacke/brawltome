import type { Lead, LeadKind } from '@brawltome/contracts'

// what a player was committed to when the first hit of an opening reached them
export type Situation = 'attacking' | 'air' | 'ground' | 'landing' | 'dodging' | 'throw'

// a miss, an attack that lost to a faster one and two that met are all an attack of their own
const byKind: Partial<Record<LeadKind, Situation>> = {
  whiff: 'attacking',
  swing: 'attacking',
  trade: 'attacking',
  dodge: 'dodging',
  landing: 'landing',
  throw: 'throw',
}

export function situationOf(lead: Lead): Situation {
  return byKind[lead.kind] ?? (lead.wasInAir ? 'air' : 'ground')
}

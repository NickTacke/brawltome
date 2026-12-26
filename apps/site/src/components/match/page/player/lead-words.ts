import type { Lead } from '@brawltome/contracts'
import { weaponMoveCode } from '../../review/move-notation'

// what the hit player was doing before an opening, in a few words. it is said of the player who was hit, or of the
// enemy the player hit

function codeOf(action: string | null): string {
  return action ? (weaponMoveCode(action).split(' ').at(-1) ?? 'attack') : 'attack'
}

const ownMovement: Record<string, string> = { jumped: 'After a jump', dashed: 'After a dash' }
const theirMovement: Record<string, string> = { jumped: 'Caught their jump', dashed: 'Caught their dash' }

function ownWords(lead: Lead): string {
  switch (lead.kind) {
    case 'whiff':
      return `Whiffed ${codeOf(lead.action)}`
    case 'swing':
      return `${codeOf(lead.action)} got beaten`
    case 'trade':
      return 'Traded hits'
    case 'dodge':
      return lead.action === 'on the spot' ? 'Spot dodged' : `Dodged ${lead.action ?? ''}`.trim()
    case 'landing':
      return 'On landing'
    case 'throw':
      return 'Hit by a throw'
    case 'free':
      return ownMovement[lead.action ?? ''] ?? (lead.wasInAir ? 'In the air' : 'On the ground')
  }
}

function theirWords(lead: Lead): string {
  switch (lead.kind) {
    case 'whiff':
      return `Punished their ${codeOf(lead.action)}`
    case 'swing':
      return `Beat their ${codeOf(lead.action)}`
    case 'trade':
      return 'Traded hits'
    case 'dodge':
      return 'Read their dodge'
    case 'landing':
      return 'Caught their landing'
    case 'throw':
      return 'Throw'
    case 'free':
      return theirMovement[lead.action ?? ''] ?? (lead.wasInAir ? 'Caught them in the air' : 'Clean hit')
  }
}

// whether it says more than where the player was
export function isTelling(lead: Lead | null): boolean {
  return lead !== null && (lead.kind !== 'free' || lead.action !== null)
}

type LeadSide = 'own' | 'theirs'

export function leadWords(lead: Lead | null, side: LeadSide): string {
  if (!lead) {
    return ''
  }

  return side === 'own' ? ownWords(lead) : theirWords(lead)
}

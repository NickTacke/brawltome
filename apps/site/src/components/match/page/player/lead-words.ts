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
      return `Traded with ${codeOf(lead.action)}`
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
      return `Traded with their ${codeOf(lead.action)}`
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

export type LeadSide = 'own' | 'theirs'

export function leadWords(lead: Lead | null, side: LeadSide): string {
  if (!lead) {
    return ''
  }

  return side === 'own' ? ownWords(lead) : theirWords(lead)
}

const movementDetail: Record<string, string> = { jumped: 'after a jump', dashed: 'after a dash' }

// what differs between the times of one finding, short enough to stand under a small picture: the move, the jump
// before it or the way of the dodge
export function leadDetail(lead: Lead | null): string {
  switch (lead?.kind) {
    case 'whiff':
      return `${codeOf(lead.action)} whiffed`
    case 'swing':
      return `${codeOf(lead.action)} beaten`
    case 'trade':
      return `${codeOf(lead.action)} traded`
    case 'dodge':
      return lead.action === 'on the spot' ? 'spot dodge' : `dodge ${lead.action ?? ''}`.trim()
    case 'free':
      return movementDetail[lead.action ?? ''] ?? ''
    default:
      return ''
  }
}

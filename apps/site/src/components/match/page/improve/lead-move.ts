import type { Lead } from '@brawltome/contracts'
import { weaponMoveCode } from '../../review/move-notation'
import { weaponOfMove } from '../../weapon-icon'

// one word of the players' notation, with the weapon it was done with when it was an attack
export type LeadMove = { code: string; weapon: string | null }

const movements: Record<string, string> = { jumped: 'Jump', dashed: 'Dash', 'threw a weapon': 'Throw' }

function attackOf(action: string | null): LeadMove | null {
  const code = action ? weaponMoveCode(action).split(' ').at(-1) : undefined

  return action && code ? { code, weapon: weaponOfMove(action) } : null
}

function wordOf(word: string | undefined): LeadMove | null {
  return word ? { code: word, weapon: null } : null
}

// what the hit player did right before it. null where they did nothing to name
export function leadMove(lead: Lead | null): LeadMove | null {
  switch (lead?.kind) {
    case 'whiff':
    case 'swing':
      return attackOf(lead.action)
    case 'dodge':
      return wordOf('Dodge')
    case 'landing':
      return wordOf('Landing')
    case 'free':
      return wordOf(movements[lead.action ?? ''])
    default:
      return null
  }
}

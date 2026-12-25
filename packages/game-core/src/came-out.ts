import { moveNotation } from '@brawltome/replay-core'
import type { GameEvent } from './look'

const isAttack = (event: GameEvent) => event.type === 'attack'

// the inputs that are a button of their own and no attack, by the event they give. only where they are pressed tells
// two dodges apart
const eventByInput: Record<string, string> = {
  jump: 'jump',
  dash: 'dash',
  'chase dodge': 'dodge',
  'gravity cancel': 'dodge',
}

// whether this is the first player doing that input, by what the game tells of
export function cameOut(event: GameEvent, input: string): boolean {
  if (event.player !== 1) {
    return false
  }

  return isAttack(event) ? moveNotation(event.move ?? '') === input : eventByInput[input] === event.type
}

// a jump and the attack out of it can be of one step, told of in any order
export const inOrder = (one: GameEvent, other: GameEvent): number =>
  one.step - other.step || Number(isAttack(one)) - Number(isAttack(other))

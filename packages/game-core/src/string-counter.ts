import { moveNotation } from '@brawltome/replay-core'
import type { GameEvent } from './look'
import type { Moment } from './moment'

export type Hit = {
  // the step it first hit on, and the last: a move can hit more than once
  at: number
  lastAt: number
  move: string
  // false when they could have dodged it
  isTrue: boolean
  // how many steps they were free before it
  freeSteps: number
}

export type StringSoFar = {
  hits: Hit[]
  // what the string did, and what they are at now
  damage: number
  totalDamage: number
}

// a dodge protects from its second step, so a hit that soon after hitstun still can't be dodged
const dodgeStartsAfterSteps = 2

// free for longer than this and the next hit starts a new string
export const STRING_ENDS_AFTER_STEPS = 25

const isOwnAttack = (event: GameEvent) => event.type === 'attack' && event.player === 1
const isOwnHit = (event: GameEvent) => event.type === 'hit' && event.attacker === 1 && event.target === 2

// works out the string the first player is on, from one step of the game at a time. a step that isn't after the last one
// is of another play, which starts with no string
export type StringCounter = {
  clear: () => void
  // the string so far, on a step with a hit
  read: (moment: Moment) => StringSoFar | undefined
}

export function createStringCounter(): StringCounter {
  let hits: Hit[] = []
  let lastStep = Number.NEGATIVE_INFINITY
  let stunnedAt = Number.NEGATIVE_INFINITY
  let startDamage = 0
  let hasAttackedSinceHit = false

  const addHit = (step: number, name: string) => {
    const last = hits.at(-1)

    if (last && !hasAttackedSinceHit) {
      last.lastAt = step

      return
    }

    const freeSteps = last ? Math.max(0, step - stunnedAt - 1) : 0
    const move = moveNotation(name) || 'throw'

    hits.push({ at: step, lastAt: step, move, isTrue: freeSteps <= dodgeStartsAfterSteps, freeSteps })
    hasAttackedSinceHit = false
  }

  const clear = () => {
    hits = []
    stunnedAt = Number.NEGATIVE_INFINITY
    hasAttackedSinceHit = false
  }

  return {
    clear,
    read: ({ step, events, players }: Moment): StringSoFar | undefined => {
      if (step <= lastStep) {
        clear()
      }

      lastStep = step

      const them = players[2]
      const hit = events.findLast(isOwnHit)

      hasAttackedSinceHit ||= events.some(isOwnAttack)

      if (hit) {
        if (step - stunnedAt > STRING_ENDS_AFTER_STEPS) {
          hits = []
          startDamage = them.damage - (hit.damage ?? 0)
        }

        addHit(step, hit.move ?? '')
      }

      if (hit || them.isStunned) {
        stunnedAt = step
      }

      if (!hit) {
        return undefined
      }

      const damage = Math.round(them.damage - startDamage)

      return { hits: hits.map((one) => ({ ...one })), damage, totalDamage: Math.round(them.damage) }
    },
  }
}

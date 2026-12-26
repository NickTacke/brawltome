// a hit, their dodge out of it, and another hit before they can do something about it
import { moveNotation } from '@brawltome/replay-core'
import { startingName } from '../combo/names'
import type { Judge } from './judge'
import { done, eventOf, framesOf, hitBy, missed } from './judge'

// 0.2 s on the ground. their dodge isn't back by then, and nobody is quicker than that
const mostStepsLanded = 12

export function judgeCaught(): Judge {
  let hasHit = false
  // a dLight hits more than once, so only a hit of the next attack or throw counts
  let hasAttackedAgain = false
  let dodgedAt: number | undefined
  let landedAt: number | undefined
  // the attack that is out and hasn't hit yet
  let tried = ''
  // whether one began before the dodge was over, and whether one began after it
  let wasEarly = false
  let wasLate = false

  return (moment, step) => {
    const { 1: me, 2: them } = moment.players
    const attack = eventOf(moment, 'attack', 1)
    const hasHitNow = hitBy(moment, 1) !== undefined

    if (!me.isInPlay) {
      return missed('Fell')
    }

    if (attack) {
      tried = moveNotation(attack.move ?? '')
    }

    if (!hasHit) {
      hasHit = hasHitNow

      return !hasHitNow && tried && !attack && me.move === '' ? missed(`${startingName(tried)} missed`) : undefined
    }

    if (!them.isInPlay) {
      return missed('No hit')
    }

    const isAttacking = attack !== undefined || eventOf(moment, 'throw', 1) !== undefined

    hasAttackedAgain ||= isAttacking

    if (hasHitNow && hasAttackedAgain) {
      return dodgedAt === undefined
        ? missed('Hit before they could dodge')
        : done(`Caught, ${framesOf(step - dodgedAt)} after the dodge`)
    }

    if (dodgedAt === undefined && eventOf(moment, 'dodge', 2)) {
      dodgedAt = step
    }

    const isDodgeOver = dodgedAt !== undefined && !them.isDodging && step > dodgedAt

    if (isAttacking) {
      wasEarly ||= !isDodgeOver
      wasLate ||= isDodgeOver
    }

    if (isDodgeOver && !them.isInAir) {
      landedAt ??= step
    }

    if (landedAt !== undefined && step - landedAt > mostStepsLanded) {
      return missed(wasEarly && !wasLate ? 'Hit into the dodge' : 'Too late. They could move again')
    }

    return undefined
  }
}

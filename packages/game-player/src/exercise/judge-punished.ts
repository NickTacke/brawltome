// a hit while they are still in the signature they missed with, and as much damage as a true combo or a signature does
// before they could do anything
import type { Judge } from './judge'
import { done, eventOf, framesOf, hitBy, missed } from './judge'

// unarmed dSig hits from its 11th step
const outAfterSteps = 12
// how long a hit that comes too late is still waited for
const lateSteps = 60
// one light does up to 16. a true combo from a dLight does 22 to 25 and a signature 24 to 27
const fullDamage = 20
// a dodge only protects from its second step, so a hit within two free ones is still true
const mostFreeSteps = 2
// an attack can hit many times. after this long it did all it does
const mostStepsBetweenHits = 8

// what they take from the first hit on, until they could have done something about it
function countDamage(first: number) {
  let damage = first
  let freeSteps = 0
  let stepsSinceHit = 0

  return (hit: number | undefined, isStunned: boolean): number | undefined => {
    damage += hit ?? 0
    freeSteps = isStunned ? 0 : freeSteps + 1
    stepsSinceHit = hit === undefined ? stepsSinceHit + 1 : 0

    const isEnough = damage >= fullDamage && stepsSinceHit > mostStepsBetweenHits

    return isEnough || freeSteps > mostFreeSteps ? Math.round(damage) : undefined
  }
}

export function judgePunished(): Judge {
  let beganAt: number | undefined
  // the last step they couldn't do anything on
  let busyUntil: number | undefined
  let count: ReturnType<typeof countDamage> | undefined

  return (moment, step) => {
    const { 2: them } = moment.players
    const isBusy = them.move !== ''
    const hit = hitBy(moment, 1)

    if (count) {
      const damage = count(hit?.damage, them.isStunned)

      if (damage === undefined) {
        return undefined
      }

      return damage >= fullDamage ? done(`Punished for ${damage}`) : missed(`Only ${damage}. dLight, then Rec does 25`)
    }

    if (beganAt === undefined && eventOf(moment, 'attack', 2)) {
      beganAt = step
    }

    if (hitBy(moment, 2)) {
      return missed('Got hit')
    }

    if (hit) {
      if (beganAt === undefined || step - beganAt < outAfterSteps) {
        return missed("Too early. Their dSig wasn't out yet")
      }

      if (!isBusy && busyUntil !== undefined && step - busyUntil > 1) {
        return missed(`${framesOf(step - busyUntil)} late. They could move again`)
      }

      count = countDamage(hit.damage ?? 0)

      return undefined
    }

    if (beganAt !== undefined && isBusy) {
      busyUntil = step
    }

    return busyUntil !== undefined && step - busyUntil > lateSteps ? missed('No hit') : undefined
  }
}

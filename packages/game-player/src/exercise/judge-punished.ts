// a hit while they are still in the signature they missed with, once it was out, without being hit by it
import type { Judge } from './judge'
import { done, eventOf, framesOf, hitBy, missed } from './judge'

// unarmed dSig hits from its 11th step
const outAfterSteps = 12
// how long a hit that comes too late is still waited for
const lateSteps = 60

export function judgePunished(): Judge {
  let beganAt: number | undefined
  // the last step they couldn't do anything on
  let busyUntil: number | undefined

  return (moment, step) => {
    const isBusy = moment.players[2].move !== ''

    if (beganAt === undefined && eventOf(moment, 'attack', 2)) {
      beganAt = step
    }

    if (hitBy(moment, 2)) {
      return missed('Got hit')
    }

    if (hitBy(moment, 1)) {
      if (beganAt === undefined || step - beganAt < outAfterSteps) {
        return missed("Too early. Their dSig wasn't out yet")
      }

      return isBusy || busyUntil === undefined
        ? done('Punished')
        : missed(`${framesOf(step - busyUntil)} late. They could move again`)
    }

    if (beganAt !== undefined && isBusy) {
      busyUntil = step
    }

    return busyUntil !== undefined && step - busyUntil > lateSteps ? missed('No hit') : undefined
  }
}

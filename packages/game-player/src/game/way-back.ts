// what a player in the air holds to get back to where they started, also from off the map
import type { Button, PlayerNow } from '@brawltome/game-core'

export type Place = { x: number; y: number }

const closeBy = 60
const airJumps = 2
// a button does something each time it is pressed anew
const pressEverySteps = 14
const pressSteps = 2

export function wayBack({ x, y, airJumpsUsed }: PlayerNow, home: Place, step: number): Button[] {
  // y goes down, so this is over the ground, and falling is enough
  const isAboveGround = y <= home.y
  const toward: Button = x < home.x ? 'right' : 'left'

  if (isAboveGround) {
    return Math.abs(x - home.x) > closeBy ? [toward] : []
  }

  if (step % pressEverySteps >= pressSteps) {
    return [toward]
  }

  return airJumpsUsed < airJumps ? [toward, 'jump'] : ['up', 'heavy']
}

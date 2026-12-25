import type { ReplayCast, ReplayTimelineInput } from '@brawltome/replay-core'
import { castCode } from './cast-code'
import type { WeaponAt } from './weapon-in-hand'
import { weaponReaderOf } from './weapon-in-hand'

// one attack a player pressed. the game casts a move in phases (`OrbNeutral`, `OrbNeutralCombo`, `OrbNeutralHit`),
// each the parent of the next, so a press is the cast that started the move with every phase chained from it
export type Press = {
  player: number
  step: number
  // as players write it, such as `nLight`
  code: string
  // the game's name for the cast that started it
  move: string
  // the game's name for what it was swung or thrown with, such as `RocketLance`
  weapon: string
}

// the game sets this on a cast a button started, though not on a throw's. effects a move sets off, such as a
// greatsword's `GreatswordAirDStanceClose`, are casts of their own without it
const pressedFlag = 0x80_0000

// a chained throw is the weapon leaving the hand, not another press
function isPressed({ flags, parent }: ReplayCast, code: string): boolean {
  return code === 'Throw' ? parent === null : (flags & pressedFlag) !== 0
}

// every press of the match in order
export function readPresses(timeline: ReplayTimelineInput): Press[] {
  const weaponAt: WeaponAt = weaponReaderOf(timeline)

  return (timeline.casts ?? []).flatMap((cast) => {
    const { player, step, move } = cast
    const code = castCode(move)

    if (code === null || !isPressed(cast, code)) {
      return []
    }

    return [{ player, step, code, move, weapon: weaponAt(player, step, code === 'Throw') }]
  })
}

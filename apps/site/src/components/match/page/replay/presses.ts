import type { ReplayCast } from '@brawltome/replay-core'
import { castCode } from './cast-code'

// one attack a player pressed. the game casts a move in phases (`OrbNeutral`, `OrbNeutralCombo`, `OrbNeutralHit`),
// each the parent of the next, so a press is the cast that started the move with every phase chained from it
export type Press = {
  player: number
  step: number
  // as players write it, such as `nlight`
  code: string
  // the game's name for the phase that started it, and for all of them
  move: string
  moves: Set<string>
}

type Opened = { press: Press; opener: ReplayCast }

// the game sets this on a cast a button started, though not on a throw's
const pressedFlag = 0x80_0000

function isPressed(cast: ReplayCast): boolean {
  return (cast.flags & pressedFlag) !== 0
}

// some signatures cast parts of themselves apart from the press, as `CannonSmashDownBG` beside `CannonSmashDown`
function isLoosePart(cast: ReplayCast, opener: ReplayCast): boolean {
  const isSameMove = castCode(opener.move) === castCode(cast.move)

  return cast.parent === null && isSameMove && isPressed(opener) && !isPressed(cast)
}

// the attack a cast is the start of, or null. a chained cast starts one when it is a different move, as a greatsword's
// bridge after its opener
function codeOfStart(cast: ReplayCast, casts: ReplayCast[]): string | null {
  const code = castCode(cast.move)
  const parent = cast.parent === null ? undefined : casts[cast.parent]

  return parent && castCode(parent.move) === code ? null : code
}

// every press of the match in order. a parent always comes before its casts, so one pass finds each phase's press
export function readPresses(casts: ReplayCast[]): Press[] {
  const presses: Press[] = []
  const pressOfCast = new Map<number, Press>()
  const latest = new Map<number, Opened>()

  for (const [index, cast] of casts.entries()) {
    const before = latest.get(cast.player)
    const loosePress = before && isLoosePart(cast, before.opener) ? before.press : undefined
    const code = loosePress ? null : codeOfStart(cast, casts)

    if (code !== null) {
      const press = { player: cast.player, step: cast.step, code, move: cast.move, moves: new Set([cast.move]) }

      presses.push(press)
      latest.set(cast.player, { press, opener: cast })
      pressOfCast.set(index, press)
      continue
    }

    const owner = loosePress ?? (cast.parent === null ? undefined : pressOfCast.get(cast.parent))

    if (owner) {
      owner.moves.add(cast.move)
      pressOfCast.set(index, owner)
    }
  }

  return presses
}

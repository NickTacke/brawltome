// a move as players write it, from the game's internal name such as `SwordAirSideCombo`. match insights name moves
// the same way on the server, but a replay reaches the page with the game's own names
import { moveCode } from '../../review/move-notation'
import { isGadget } from '../../weapon-icon'
import { weaponLabel } from '../../weapon-label'

// first match wins, so the longer prefixes come first
const moveShapes: Array<[RegExp, string]> = [
  [/^SmashNeutral/, 'nSig'],
  // a neutral sig some legends throw upwards; the game counts it as one
  [/^SmashUp/, 'nSig'],
  [/^SmashSide/, 'sSig'],
  [/^SmashDown/, 'dSig'],
  [/^AirUpHeavy/, 'Rec'],
  [/^GroundPound/, 'GP'],
  [/^AirDown/, 'dAir'],
  [/^AirSide/, 'sAir'],
  [/^Air/, 'nAir'],
  [/^Neutral/, 'nLight'],
  [/^Side/, 'sLight'],
  [/^Down/, 'dLight'],
  [/^Throw/, 'Throw'],
]

// a greatsword string after its opener, as in `SNBridge` or `NN2Ender`: the last direction is the hit's own
const greatswordString = /([NSD])\d*(?:GC)?(?:Bridge|Ender)$/

// tells the hits of a greatsword string apart, which are all written as the light attack that was pressed. empty for any
// other move
export function stringPartOf(move: string): string {
  return greatswordString.exec(move)?.[0] ?? ''
}

// a weapon or item in flight is cast by the game, not pressed
const thrownObject = /Thrown|Explode/

// a chakram attack that also joins or splits the chakrams is still that attack
const modeSwap = /^ModeSwap/

// `sAir` for `SwordAirSideCombo`, and null for a cast that is no attack, such as a dash or a jump
export function castCode(cast: string): string | null {
  if (thrownObject.test(cast)) {
    return null
  }

  // the first word is the weapon, or Base when unarmed, or Charge for a throw
  const rest = cast.replace(/^[A-Z][a-z]+/, '').replace(modeSwap, '')
  const direction = greatswordString.exec(rest)?.[1]

  if (direction) {
    return `${direction.toLowerCase()}Light`
  }

  return moveShapes.find(([pattern]) => pattern.test(rest))?.[1] ?? null
}

// what hit someone always has a name: a gadget goes by what it is, a weapon in flight is a throw, two hits meeting a
// clash, and a move no rule knows keeps its own
export function hitCode(move: string, weapon: string): string {
  // the game names no weapon for it
  if (move.startsWith('Clash')) {
    return 'Clash'
  }

  if (isGadget(weapon)) {
    return weaponLabel(weapon)
  }

  return thrownObject.test(move) ? 'Throw' : (castCode(move) ?? move.toLowerCase())
}

// from the name the insights give a move. they leave the attacks that join or split the chakrams as the game has them
export function insightCode(name: string, weapon: string): string {
  return isGadget(weapon) || modeSwap.test(name) ? hitCode(`Chakram${name}`, weapon) : moveCode(name)
}

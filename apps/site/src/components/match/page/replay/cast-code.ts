// a move as players write it, from the game's internal name such as `SwordAirSideCombo`. match insights name moves
// the same way on the server, but a replay reaches the page with the game's own names
import { moveNotation } from '@brawltome/replay-core'
import { moveCode } from '../../review/move-notation'

// a weapon or item in flight is cast by the game, not pressed
const thrownObject = /Thrown|Explode/

// a chakram attack that also joins or splits the chakrams is still that attack
const modeSwap = /^ModeSwap/
const weaponModeSwap = /^([A-Z][a-z]+)ModeSwap/

// `sair` for `SwordAirSideCombo`, and null for a cast that is no attack, such as a dash or a jump
export function castCode(cast: string): string | null {
  if (thrownObject.test(cast)) {
    return null
  }

  const code = moveNotation(cast.replace(weaponModeSwap, '$1'))

  // two hits meeting are nobody's press
  return code === '' || code === 'clash' ? null : code
}

// what hit someone always has a name: a weapon in flight is a throw, two hits meeting a clash, and a move no rule knows
// keeps its own
export function hitCode(move: string): string {
  if (move.startsWith('Clash')) {
    return 'clash'
  }

  return thrownObject.test(move) ? 'throw' : (castCode(move) ?? move.toLowerCase())
}

// from the name the insights give a move. they leave the attacks that join or split the chakrams as the game has them
export function insightCode(name: string): string {
  return modeSwap.test(name) ? hitCode(`Chakram${name}`) : moveCode(name)
}

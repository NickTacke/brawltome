// a move as players write it, from the game's internal name such as `SwordAirSideCombo`. match insights name moves
// the same way on the server, but a replay reaches the page with the game's own names

// first match wins, so the longer prefixes come first
const moveShapes: Array<[RegExp, string]> = [
  [/^SmashNeutral/, 'nsig'],
  // a neutral sig some legends throw upwards; the game counts it as one
  [/^SmashUp/, 'nsig'],
  [/^SmashSide/, 'ssig'],
  [/^SmashDown/, 'dsig'],
  [/^AirUpHeavy/, 'rec'],
  [/^GroundPound/, 'gp'],
  [/^AirDown/, 'dair'],
  [/^AirSide/, 'sair'],
  [/^Air/, 'nair'],
  [/^Neutral/, 'nlight'],
  [/^Side/, 'slight'],
  [/^Down/, 'dlight'],
  [/^Throw/, 'throw'],
]

// a greatsword string after its opener, as in `SNBridge` or `NN2Ender`: the last direction is the hit's own
const greatswordString = /([NSD])\d*(?:GC)?(Bridge|Ender)$/

// a weapon or item in flight is cast by the game, not pressed
const thrownObject = /Thrown|Explode/

// `sair` for `SwordAirSideCombo`, and null for a cast that is no attack, such as a dash or a jump
export function castCode(cast: string): string | null {
  if (thrownObject.test(cast)) {
    return null
  }

  // the first word is the weapon, or Base when unarmed, or Charge for a throw
  const rest = cast.replace(/^[A-Z][a-z]+/, '')
  const [, direction, part] = greatswordString.exec(rest) ?? []

  if (direction && part) {
    return `${direction}${part}`.toLowerCase()
  }

  return moveShapes.find(([pattern]) => pattern.test(rest))?.[1] ?? null
}

// what hit someone always has a name: a weapon in flight is a throw, and a move no rule knows keeps its own
export function hitCode(move: string): string {
  return thrownObject.test(move) ? 'throw' : (castCode(move) ?? move.toLowerCase())
}

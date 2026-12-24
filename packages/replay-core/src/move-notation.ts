// a move as players write it, from the game's internal name such as `SwordAirSideCombo`. the site's match insights
// name moves the same way; this package is published on its own, so it keeps its own short copy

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
  [/Thrown|Explode/, 'throw'],
  [/^Light$/, 'clash'],
]

// a greatsword string after its opener, as in `SNBridge` or `NN2Ender`: the last direction is the hit's own
const greatswordString = /([NSD])\d*(?:GC)?(Bridge|Ender)$/

const directionCodes: Record<string, string> = { N: 'n', S: 's', D: 'd' }

// moveNotation is `sair` for `SwordAirSideCombo`, and empty for a name that is no attack, such as a stance
export function moveNotation(move: string): string {
  // the first word is the weapon, or Base when unarmed, or Charge for a thrown weapon
  const rest = move.replace(/^[A-Z][a-z]+/, '')
  const greatswordMatch = greatswordString.exec(rest)

  if (greatswordMatch) {
    return `${directionCodes[greatswordMatch[1] ?? ''] ?? ''}${greatswordMatch[2]?.toLowerCase() ?? ''}`
  }

  const shape = moveShapes.find(([pattern]) => pattern.test(rest))

  return shape?.[1] ?? ''
}

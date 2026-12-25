// the moves of a match as the page names them, from the game's two ways of naming them: the counter keys in a
// player's stats (`nLight`) and the internal names in the timeline (`FistsSmashSideComboLuchador`)

const counterLabels: Record<string, string> = {
  nLight: 'Neutral light',
  sLight: 'Side light',
  dLight: 'Down light',
  nAir: 'Neutral air',
  sAir: 'Side air',
  dAir: 'Down air',
  nHeavy: 'Neutral sig',
  sHeavy: 'Side sig',
  dHeavy: 'Down sig',
  Recovery: 'Recovery',
  GroundPound: 'Ground pound',
  Throw: 'Throw',
}

// first match wins, so the longer prefixes come first
const moveShapes: Array<[RegExp, string]> = [
  [/^SmashNeutral/, 'Neutral sig'],
  // a neutral sig some legends throw upwards; the game counts it as one
  [/^SmashUp/, 'Neutral sig'],
  [/^SmashSide/, 'Side sig'],
  [/^SmashDown/, 'Down sig'],
  [/^AirUpHeavy/, 'Recovery'],
  [/^GroundPound/, 'Ground pound'],
  [/^AirDown/, 'Down air'],
  [/^AirSide/, 'Side air'],
  [/^Air/, 'Neutral air'],
  [/^Neutral/, 'Neutral light'],
  [/^Side/, 'Side light'],
  [/^Down/, 'Down light'],
  // a sticky bomb hits whoever it sticks to or jumps over to, and once more when it goes off
  [/Thrown|Explode|^BombPass/, 'Thrown'],
  [/^Light$/, 'Clash'],
]

// a greatsword string after its opener: the game names the way there, then the hit, as in `SNBridge` or `NN2Ender`.
// the last direction is the hit's own
const greatswordString = /([NSD])\d*(?:GC)?(Bridge|Ender)$/

const directionNames: Record<string, string> = { N: 'Neutral', S: 'Side', D: 'Down' }

// `nLight` is `Neutral light`
export function counterLabel(key: string): string {
  return counterLabels[key] ?? key
}

// an attack that also joins or splits the chakrams, which the game counts as that attack
const modeSwap = /^ModeSwap/

// from the game's internal name, such as `FistsSmashSideComboLuchador`
export function moveLabel(move: string): string {
  // the first word is the weapon in the game's own naming (Base, Lance, Boomerang), which can differ from the weapon's
  const rest = move.replace(/^[A-Z][a-z]+/, '').replace(modeSwap, '')
  const string = greatswordString.exec(rest)

  if (string) {
    return `${directionNames[string[1] ?? '']} ${string[2]?.toLowerCase()}`
  }

  const shape = moveShapes.find(([pattern]) => pattern.test(rest))

  return shape?.[1] ?? (rest || move)
}

const lightKeys: Record<string, string> = { Neutral: 'nLight', Side: 'sLight', Down: 'dLight' }

// null for a move the game doesn't count, like a clash. a greatsword string counts as the light attack of its own
// direction: `Neutral bridge` is `nLight`
export function counterKeyOf(label: string): string | null {
  const counted = Object.entries(counterLabels).find(([, name]) => name === label)

  if (counted) {
    return counted[0]
  }

  const [direction, part] = label.split(' ')

  if (part !== 'bridge' && part !== 'ender') {
    return null
  }

  return lightKeys[direction ?? ''] ?? null
}

// the keys are every name the insights give a move

const moveCodes: Record<string, string> = {
  'Neutral light': 'nLight',
  'Side light': 'sLight',
  'Down light': 'dLight',
  'Neutral air': 'nAir',
  'Side air': 'sAir',
  'Down air': 'dAir',
  Recovery: 'Rec',
  'Ground pound': 'GP',
  'Neutral sig': 'nSig',
  'Side sig': 'sSig',
  'Down sig': 'dSig',
  Throw: 'Throw',
  Thrown: 'Throw',
  Clash: 'Clash',
  // a greatsword's string goes on with the light attack of each direction
  'Neutral bridge': 'nLight',
  'Side bridge': 'sLight',
  'Down bridge': 'dLight',
  'Neutral ender': 'nLight',
  'Side ender': 'sLight',
  'Down ender': 'dLight',
}

export function moveCode(name: string): string {
  return moveCodes[name] ?? name.toLowerCase()
}

// `Axe side light` becomes `axe sLight`
export function weaponMoveCode(weaponMove: string): string {
  const lowered = weaponMove.toLowerCase()
  const named = Object.entries(moveCodes).find(([name]) => lowered.endsWith(` ${name.toLowerCase()}`))

  if (!named) {
    return lowered
  }

  const [name, code] = named

  return `${lowered.slice(0, -name.length)}${code}`
}

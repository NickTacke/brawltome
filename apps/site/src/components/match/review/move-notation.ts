import { moveCodes } from '@brawltome/contracts/match-insights-rules'

export { moveCode } from '@brawltome/contracts/match-insights-rules'

// `Axe side light` becomes `axe slight`
export function weaponMoveCode(weaponMove: string): string {
  const lowered = weaponMove.toLowerCase()
  const named = Object.entries(moveCodes).find(([name]) => lowered.endsWith(` ${name.toLowerCase()}`))

  if (!named) {
    return lowered
  }

  const [name, code] = named

  return `${lowered.slice(0, -name.length)}${code}`
}

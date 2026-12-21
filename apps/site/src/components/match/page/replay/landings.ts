import type { Press } from './presses'
import type { TimelineHit } from './timeline-hits'

// what a press did to the enemies: its hits as one landing, so a move that hits three times lands once
export type Landing = { step: number; lastStep: number; target: number; damage: number }

function isThrownHit(hit: TimelineHit): boolean {
  return hit.weapon.startsWith('Throw')
}

// two attacks that meet both hit, and the game then names neither the move nor the weapon
export function isClash(hit: TimelineHit): boolean {
  return hit.move.startsWith('Clash')
}

function couldHaveHit(press: Press, hit: TimelineHit): boolean {
  if (isThrownHit(hit)) {
    return press.code === 'throw'
  }

  return isClash(hit) ? press.code !== 'throw' : press.moves.has(hit.move)
}

// a hit is its attacker's last press that cast the move; a thrown weapon's hit is their last throw, and a clash the
// last attack they swung
export function pressOfHit(presses: Press[], hit: TimelineHit): Press | undefined {
  return presses.findLast(
    (press) => press.player === hit.attacker && press.step <= hit.step && couldHaveHit(press, hit),
  )
}

export function readLandings(presses: Press[], enemyHits: TimelineHit[]): Map<Press, Landing> {
  const landings = new Map<Press, Landing>()

  for (const hit of enemyHits) {
    const press = pressOfHit(presses, hit)

    if (!press) {
      continue
    }

    const landing = landings.get(press)

    if (!landing) {
      landings.set(press, { step: hit.step, lastStep: hit.step, target: hit.target, damage: hit.damage })
      continue
    }

    landing.lastStep = hit.step
    landing.damage += hit.damage
  }

  return landings
}

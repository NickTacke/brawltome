import type { Press } from './presses'
import type { TimelineHit } from './timeline-hits'

// what one press did to one enemy: its hits on them as one, so a move that hits three times is one blow
export type Blow = {
  attacker: number
  target: number
  step: number
  lastStep: number
  damage: number
  // null for damage nobody pressed for, such as a sidekick flying by
  press: Press | null
}

// a press that hit, with its blow on every enemy it reached
export type Landing = { step: number; lastStep: number; damage: number; blows: Blow[] }

export type Landings = {
  // every blow of the match in the order they landed
  blows: Blow[]
  byPress: Map<Press, Landing>
}

// a thrown weapon names itself after its icon, so a thrown rocket lance hits as `ThrowLance`
const thrownWeapons: Record<string, string> = { ThrowLance: 'RocketLance' }

function thrownNameOf({ weapon }: TimelineHit): string {
  return thrownWeapons[weapon] ?? weapon.replace(/^Throw/, '')
}

// two attacks that meet both hit, and the game then names neither the move nor the weapon
function isClash(hit: TimelineHit): boolean {
  return hit.move.startsWith('Clash')
}

// a hit is the last attack its attacker swung when it comes from that weapon, or is a clash; the insights count it so
// too. anything else was thrown, a weapon or an item
function pressOfHit(presses: Press[], hit: TimelineHit): Press | null {
  const before = presses.filter((press) => press.player === hit.attacker && press.step <= hit.step)
  const swung = before.findLast((press) => press.code !== 'throw')

  if (swung && (hit.weapon === swung.weapon || isClash(hit))) {
    return swung
  }

  const thrown = thrownNameOf(hit)

  return before.findLast((press) => press.code === 'throw' && press.weapon === thrown) ?? null
}

function readBlows(presses: Press[], enemyHits: TimelineHit[]): Blow[] {
  const blows: Blow[] = []

  for (const hit of enemyHits) {
    const press = pressOfHit(presses, hit)
    const known = press ? blows.find((blow) => blow.press === press && blow.target === hit.target) : undefined

    if (known) {
      known.lastStep = hit.step
      known.damage += hit.damage
    } else {
      const { attacker, target, step, damage } = hit

      blows.push({ attacker, target, step, lastStep: step, damage, press })
    }
  }

  return blows
}

export function readLandings(presses: Press[], enemyHits: TimelineHit[]): Landings {
  const blows = readBlows(presses, enemyHits)
  const byPress = new Map<Press, Landing>()

  for (const blow of blows) {
    if (!blow.press) {
      continue
    }

    const landing = byPress.get(blow.press)

    byPress.set(blow.press, {
      step: landing?.step ?? blow.step,
      lastStep: Math.max(landing?.lastStep ?? 0, blow.lastStep),
      damage: (landing?.damage ?? 0) + blow.damage,
      blows: [...(landing?.blows ?? []), blow],
    })
  }

  return { blows, byPress }
}

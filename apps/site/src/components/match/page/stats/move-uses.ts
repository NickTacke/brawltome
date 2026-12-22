import { timeAt } from '@brawltome/replay-core'
import type { MatchStory } from '../match-story'
import type { Blow } from '../replay/landings'
import type { Swings } from '../replay/swings'
import { koOfBlow } from '../strings/string-run'

// one time a move was pressed, and what came of it
export type MoveUse = {
  timeMs: number
  // every enemy it hit, nobody for a miss
  targets: number[]
  damage: number
  // whose stocks it took, the last one out last
  victims: number[]
}

export type UsedMove = { code: string; uses: MoveUse[]; landed: number; damage: number }

export type UsedWeapon = {
  weapon: string
  damage: number
  // the openings that began with a hit of this weapon
  openings: number
  // the one that did the most damage first
  moves: UsedMove[]
}

type Pressed = { weapon: string; code: string; use: MoveUse }

function victimsOf(swings: Swings, blows: Blow[]): number[] {
  const taken = blows.flatMap((blow) => {
    const koStep = koOfBlow(swings, blow)

    return koStep === null ? [] : [{ victim: blow.target, koStep }]
  })

  return taken.toSorted((left, right) => left.koStep - right.koStep).map(({ victim }) => victim)
}

function readPressed(swings: Swings, slot: number): Pressed[] {
  const own = swings.presses.filter((press) => press.player === slot)

  return own.map((press) => {
    const landing = swings.landings.get(press)
    const blows = landing?.blows ?? []

    const use = {
      timeMs: timeAt(swings.timeline, landing?.step ?? press.step),
      targets: blows.map(({ target }) => target),
      damage: landing?.damage ?? 0,
      victims: victimsOf(swings, blows),
    }

    return { weapon: press.weapon, code: press.code, use }
  })
}

function moveOf(code: string, pressed: Pressed[]): UsedMove {
  const uses = pressed.filter((entry) => entry.code === code).map((entry) => entry.use)

  return {
    code,
    uses,
    landed: uses.filter((use) => use.targets.length > 0).length,
    damage: uses.reduce((total, use) => total + use.damage, 0),
  }
}

function countOpenings(story: MatchStory, slot: number, weapon: string): number {
  return story.openings.filter((opening) => opening.attacker === slot && opening.hits[0]?.weapon === weapon).length
}

// everything a player pressed, by the weapon it was swung or thrown with, the one that did the most damage first
export function readUsedWeapons(swings: Swings, story: MatchStory, slot: number): UsedWeapon[] {
  const pressed = readPressed(swings, slot)
  const weapons = [...new Set(pressed.map((entry) => entry.weapon))]

  const used = weapons.map((weapon) => {
    const withWeapon = pressed.filter((entry) => entry.weapon === weapon)
    const codes = [...new Set(withWeapon.map((entry) => entry.code))]

    const moves = codes
      .map((code) => moveOf(code, withWeapon))
      .toSorted((left, right) => right.damage - left.damage || right.uses.length - left.uses.length)

    const damage = moves.reduce((total, move) => total + move.damage, 0)

    return { weapon, damage, openings: countOpenings(story, slot, weapon), moves }
  })

  return used.toSorted((left, right) => right.damage - left.damage)
}

// what a player did with items: bombs and other gadgets they threw, and what a sidekick did for them
export function itemDamageOf({ blows }: Swings, slot: number, weapons: Set<string>): number {
  return blows
    .filter(({ attacker, press }) => attacker === slot && !weapons.has(press?.weapon ?? ''))
    .reduce((total, blow) => total + blow.damage, 0)
}

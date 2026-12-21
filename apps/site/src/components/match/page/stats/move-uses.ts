import { timeAt } from '@brawltome/replay-core'
import { sameHitMs } from '../clips/clip'
import type { MatchStory } from '../match-story'
import type { Landing } from '../replay/landings'
import type { Swings } from '../replay/swings'

// one time a move was pressed, and what came of it
export type MoveUse = {
  timeMs: number
  // who it hit; null for a miss
  target: number | null
  damage: number
  isKo: boolean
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

// the killing hit is known from the insights, and the landing from the replay
function tookStock({ timeline }: Swings, story: MatchStory, slot: number, landing: Landing): boolean {
  const fromMs = timeAt(timeline, landing.step) - sameHitMs
  const toMs = timeAt(timeline, landing.lastStep) + sameHitMs

  return story.kos.some(
    ({ killer, victim, flightFromMs }) =>
      killer === slot && victim === landing.target && flightFromMs >= fromMs && flightFromMs <= toMs,
  )
}

function readPressed(swings: Swings, story: MatchStory, slot: number): Pressed[] {
  const { timeline, presses, landings, weaponAt } = swings
  const own = presses.filter((press) => press.player === slot)

  return own.map((press) => {
    const landing = landings.get(press)

    const use = {
      timeMs: timeAt(timeline, landing?.step ?? press.step),
      target: landing?.target ?? null,
      damage: landing?.damage ?? 0,
      isKo: landing !== undefined && tookStock(swings, story, slot, landing),
    }

    return { weapon: weaponAt(slot, press.step), code: press.code, use }
  })
}

function moveOf(code: string, pressed: Pressed[]): UsedMove {
  const uses = pressed.filter((entry) => entry.code === code).map((entry) => entry.use)

  return {
    code,
    uses,
    landed: uses.filter((use) => use.target !== null).length,
    damage: uses.reduce((total, use) => total + use.damage, 0),
  }
}

function countOpenings(story: MatchStory, slot: number, weapon: string): number {
  return story.openings.filter((opening) => opening.attacker === slot && opening.hits[0]?.weapon === weapon).length
}

// everything a player pressed, by the weapon in their hands, the one that did the most damage first
export function readUsedWeapons(swings: Swings, story: MatchStory, slot: number): UsedWeapon[] {
  const pressed = readPressed(swings, story, slot)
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

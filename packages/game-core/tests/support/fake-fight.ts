// a game of a few rules: a down light that stuns for less the more damage they have, a jump, and a side air out of it.
// whoever is free and dodges is out on the step after
import type { Button, Game, GameEvent, Slot } from '../../src'
import { momentOf } from '../../src/moment'
import { attack, hit, lookAt } from './look'
import { ABOUT } from './tiny-game'

export const HIT_AFTER_STEPS = 3
// what is pressed sooner after the hit is lost
export const BUSY_STEPS = 4
const airHitAfterSteps = 2
const stunSteps = 10

type Held = Record<Slot, readonly Button[]>

export function fakeFight(): Game {
  let step = 0
  let held: Held = { 1: [], 2: [] }
  let before: Held = held
  let damage = 0
  let hits: GameEvent[] = []
  let readyAt = 0
  let isInAir = false
  let stunnedUntil = 0
  let outAt = Number.POSITIVE_INFINITY

  const isDown = (slot: Slot, button: Button) => held[slot].includes(button) && !before[slot].includes(button)

  const act = (move: string, afterSteps: number): GameEvent[] => {
    hits = [...hits, hit(step + afterSteps, move)]

    return [attack(step, move)]
  }

  const ownEvents = (): GameEvent[] => {
    if (step < readyAt) {
      return []
    }

    const jumps: GameEvent[] = isDown(1, 'jump') ? [{ step, type: 'jump', player: 1 }] : []

    isInAir ||= jumps.length > 0

    if (!isDown(1, 'light')) {
      return jumps
    }

    if (isInAir && held[1].includes('right')) {
      return [...jumps, ...act('SwordAirSide', airHitAfterSteps)]
    }

    readyAt = step + HIT_AFTER_STEPS + BUSY_STEPS

    return [...jumps, ...act('SwordDown', HIT_AFTER_STEPS)]
  }

  const next = () => {
    const own = ownEvents()
    const landed = hits.filter((one) => one.step === step && step <= outAt)

    if (landed.length > 0) {
      stunnedUntil = step + stunSteps - damage / 10
    } else if (step > stunnedUntil && isDown(2, 'dodge')) {
      outAt = Math.min(outAt, step)
    }

    const them = { hitstun: step <= stunnedUntil, damage }
    const moment = momentOf(lookAt({ step, events: [...own, ...landed], players: { '2': them } }))

    before = held
    step++

    return moment
  }

  return {
    about: { ...ABOUT, players: [] },
    reset: (start = {}) => {
      step = 0
      held = { 1: [], 2: [] }
      before = held
      damage = start[2]?.damage ?? 0
      hits = []
      readyAt = 0
      isInAir = false
      stunnedUntil = -1
      outAt = Number.POSITIVE_INFINITY

      return next()
    },
    give: () => {},
    hold: (slot, buttons) => {
      held = { ...held, [slot]: [...buttons] }
    },
    step: next,
    restart: async () => {},
    close: () => {},
  }
}

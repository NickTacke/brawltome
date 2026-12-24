import { describe, expect, test } from 'bun:test'
import type { Look } from '../src/game/look'
import type { Setup } from '../src/game/messages'
import { createPractice } from '../src/game/practice'
import { BUTTON_BITS } from '../src/input/buttons'
import { lookAt } from './support/look'

type Change = (look: Look, step: number) => Look

// a game that stands still, but for what a test changes in it
function fakeGame(change: Change = (look) => look) {
  const calls: string[] = []
  const held: Record<number, number> = {}
  let step = 0

  return {
    calls,
    held,
    restore: () => {
      calls.push('restore')
      step = 0
    },
    hold: (slot: number, buttons: number) => {
      held[slot] = buttons
    },
    setDamage: (slot: number, damage: number) => {
      calls.push(`damage ${slot} ${damage}`)
    },
    setWeapon: (slot: number, weapon: string) => {
      calls.push(`weapon ${slot} ${weapon}`)
    },
    step: () => {
      step++

      return change(lookAt({ step }), step)
    },
  }
}

const setup: Setup = { weapon: 'Hammer', damage: 60, opponent: 'stands' }

function stepsUntilRestore(game: ReturnType<typeof fakeGame>, held: number, most: number): number {
  const practice = createPractice(game)

  game.calls.length = 0

  for (let step = 1; step <= most; step++) {
    practice.step(held)

    if (game.calls.includes('restore')) {
      return step
    }
  }

  return Number.POSITIVE_INFINITY
}

describe('practice', () => {
  test('starts from the save with the weapon and damage asked for, every time', () => {
    const game = fakeGame()
    const practice = createPractice(game)

    practice.change(setup)
    practice.reset()

    const once = ['restore', 'weapon 1 Hammer', 'damage 2 60']

    expect(game.calls).toEqual(['restore', ...once, ...once])
  })

  test('starts over soon after a knockout', () => {
    const game = fakeGame((look, step) => (step >= 10 ? lookAt({ step, players: { '2': { status: 'ko' } } }) : look))

    expect(stepsUntilRestore(game, 0, 200)).toBeWithin(45, 55)
  })

  test('starts over before the saved match ends, sooner when nothing goes on', () => {
    expect(stepsUntilRestore(fakeGame(), 0, 9000)).toBe(6001)
    expect(stepsUntilRestore(fakeGame(), BUTTON_BITS.left, 9000)).toBe(8701)
  })

  test('holds what the player holds, and the opponent does as asked', () => {
    const game = fakeGame((look, step) => ({
      ...look,
      state: { ...look.state, '2': { ...look.state['2'], hitstun: [[step, true]], lastHit: [[step, step]] } },
    }))

    const practice = createPractice(game, () => 0.99)
    const held: number[] = []

    practice.change({ ...setup, opponent: 'dodges out' })

    for (let step = 0; step < 4; step++) {
      practice.step(BUTTON_BITS.light)
      held.push(game.held[2])
    }

    expect(game.held[1]).toBe(BUTTON_BITS.light)
    // the first step comes before a way out was picked again, and dodge is pressed every other step
    expect(held.map((buttons) => (buttons & BUTTON_BITS.dodge) !== 0)).toEqual([true, false, true, false])
  })
})

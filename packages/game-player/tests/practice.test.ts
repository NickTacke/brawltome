import { describe, expect, test } from 'bun:test'
import type { Button, Moment, PlayerStart, Slot, Start } from '@brawltome/game-core'
import type { Setup } from '../src/game/messages'
import type { Practice } from '../src/game/practice'
import { createPractice } from '../src/game/practice'
import { attack, knockedOut, momentAt } from './support/look'

type Change = (moment: Moment, step: number) => Moment

const about = { format: 1, patch: '11.00', steps: 8700, players: [] }

// a game that stands still, but for what a test changes in it
function fakeGame(change: Change = (moment) => moment) {
  const starts: Start[] = []
  const held: Record<number, Button[]> = {}
  const given: Array<[step: number, slot: Slot, what: PlayerStart]> = []
  let played = 0

  const step = () => {
    played++

    return change(momentAt(played), played)
  }

  return {
    about,
    starts,
    held,
    given,
    give: (slot: Slot, what: PlayerStart) => {
      given.push([played, slot, what])
    },
    reset: (start: Start = {}) => {
      starts.push(start)
      played = 0

      return step()
    },
    hold: (slot: number, buttons: Iterable<Button>) => {
      held[slot] = [...buttons]
    },
    step,
  }
}

const holding = (...buttons: Button[]) => ({ buttons, isNeutralFirst: true })

const setup: Setup = { weapon: 'Hammer', damage: 60, opponent: 'stands' }

function stepsUntilReset(game: ReturnType<typeof fakeGame>, held: Button[], most: number): number {
  const practice = createPractice(game)

  game.starts.length = 0

  for (let step = 1; step <= most; step++) {
    practice.step(holding(...held))

    if (game.starts.length > 0) {
      return step
    }
  }

  return Number.POSITIVE_INFINITY
}

function playSteps(practice: Practice, steps: number): void {
  for (let step = 0; step < steps; step++) {
    practice.step(holding())
  }
}

describe('practice', () => {
  test('starts from the save with the weapon and damage asked for, every time', () => {
    const game = fakeGame()
    const practice = createPractice(game)

    practice.begin(setup)
    practice.reset()

    const start = { 1: { weapon: 'Hammer' }, 2: { damage: 60 } }

    expect(game.starts).toEqual([{}, start, start])
  })

  test('goes on after a knockout, and gives the weapon and the damage back', () => {
    const out = { ...momentAt(0).players[1], ...knockedOut }

    const game = fakeGame((moment, step) => {
      const isOut = step >= 10 && step < 300

      return isOut ? { ...moment, players: { ...moment.players, 1: out } } : { ...moment }
    })

    const practice = createPractice(game)

    practice.begin({ ...setup, damage: 0 })
    game.starts.length = 0
    playSteps(practice, 2000)

    expect(game.starts).toEqual([])
    expect(game.given).toEqual([[300, 1, { weapon: 'Hammer' }]])
  })

  test('puts the damage back after a pause, not while the player attacks', () => {
    let damage = 60

    const game = fakeGame((_moment, step) => {
      damage = step === 10 ? 75 : damage

      const them = { damage, isStunned: step >= 10 && step < 40, lastHitAt: step >= 10 ? 10 : undefined }

      return momentAt(step, them, step === 100 ? [attack(step, 'SwordSide')] : [])
    })

    const practice = createPractice(game)

    practice.begin(setup)

    const give = game.give

    game.give = (slot, what) => {
      damage = what.damage ?? damage
      give(slot, what)
    }

    playSteps(practice, 300)
    // the last attack was at step 100
    expect(game.given).toEqual([[226, 2, { damage: 60 }]])

    practice.change({ ...setup, damage: 120 })
    playSteps(practice, 5)
    expect(game.given.slice(1)).toEqual([[302, 2, { damage: 120 }]])
    expect(game.starts).toHaveLength(2)
  })

  test('leaves a string alone while a move has hold of them', () => {
    const game = fakeGame((_moment, step) => momentAt(step, { status: 'held', damage: 75, isInAir: true }))
    const practice = createPractice(game)

    practice.begin(setup)
    game.starts.length = 0
    playSteps(practice, 200)

    expect(game.given).toEqual([])
    expect(game.held[2]).toEqual([])
    expect(game.starts).toEqual([])
  })

  test('has the opponent come back once a string is over', () => {
    const game = fakeGame((_moment, step) =>
      step > 1 ? momentAt(step, { x: 900, y: 50, isInAir: true }) : momentAt(1),
    )

    const practice = createPractice(game)

    practice.begin({ ...setup, damage: 0 })
    playSteps(practice, 20)
    expect(game.held[2]).toEqual([])

    playSteps(practice, 20)
    expect(game.held[2]).toContain('left')
  })

  test('starts over before the saved match ends, sooner at a moment nobody minds', () => {
    const isOutAt = (from: number) => (moment: Moment, step: number) =>
      step >= from ? momentAt(step, knockedOut) : moment

    expect(stepsUntilReset(fakeGame(), [], 9000)).toBe(7451)
    expect(stepsUntilReset(fakeGame(isOutAt(8000)), ['left'], 9000)).toBe(7999)
    expect(stepsUntilReset(fakeGame(), ['left'], 9000)).toBe(8701)
  })

  test('letting go of the buttons for a moment is no reason to start over', () => {
    const game = fakeGame()
    const practice = createPractice(game)

    game.starts.length = 0

    for (let step = 0; step < 8600; step++) {
      practice.step(step % 100 === 0 ? holding('light') : holding())
    }

    expect(game.starts).toEqual([])
  })

  test('holds what the player holds, and the opponent does as asked', () => {
    const game = fakeGame((_moment, step) => momentAt(step, { isStunned: true, lastHitAt: step }))
    const practice = createPractice(game, () => 0.99)
    const held: boolean[] = []

    practice.begin({ ...setup, opponent: 'dodges out' })

    for (let step = 0; step < 4; step++) {
      practice.step(holding('light'))
      held.push(game.held[2].includes('dodge'))
    }

    expect(game.held[1]).toEqual(['light'])
    // the first step comes before a way out was picked again, and dodge is pressed every other step
    expect(held).toEqual([true, false, true, false])
  })
})

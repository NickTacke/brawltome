import { describe, expect, test } from 'bun:test'
import type { Button, Moment, Start } from '@brawltome/game-core'
import type { Setup } from '../src/game/messages'
import { createPractice } from '../src/game/practice'
import { momentAt } from './support/look'

type Change = (moment: Moment, step: number) => Moment

const about = { format: 1, patch: '11.00', steps: 8700, players: [] }

// a game that stands still, but for what a test changes in it
function fakeGame(change: Change = (moment) => moment) {
  const starts: Start[] = []
  const held: Record<number, Button[]> = {}
  let played = 0

  const step = () => {
    played++

    return change(momentAt(played), played)
  }

  return {
    about,
    starts,
    held,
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

describe('practice', () => {
  test('starts from the save with the weapon and damage asked for, every time', () => {
    const game = fakeGame()
    const practice = createPractice(game)

    practice.change(setup)
    practice.reset()

    const start = { 1: { weapon: 'Hammer' }, 2: { damage: 60 } }

    expect(game.starts).toEqual([{}, start, start])
  })

  test('starts over soon after a knockout', () => {
    const game = fakeGame((moment, step) => (step >= 10 ? momentAt(step, { status: 'ko' }) : moment))

    expect(stepsUntilReset(game, [], 200)).toBeWithin(45, 55)
  })

  test('starts over before the saved match ends, sooner when nothing goes on', () => {
    expect(stepsUntilReset(fakeGame(), [], 9000)).toBe(6001)
    expect(stepsUntilReset(fakeGame(), ['left'], 9000)).toBe(8701)
  })

  test('holds what the player holds, and the opponent does as asked', () => {
    const game = fakeGame((_moment, step) => momentAt(step, { isStunned: true, lastHitAt: step }))
    const practice = createPractice(game, () => 0.99)
    const held: boolean[] = []

    practice.change({ ...setup, opponent: 'dodges out' })

    for (let step = 0; step < 4; step++) {
      practice.step(holding('light'))
      held.push(game.held[2].includes('dodge'))
    }

    expect(game.held[1]).toEqual(['light'])
    // the first step comes before a way out was picked again, and dodge is pressed every other step
    expect(held).toEqual([true, false, true, false])
  })
})

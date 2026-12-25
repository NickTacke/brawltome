import { expect, test } from 'bun:test'
import { createPace } from '../src/game/pace'

function stepsIn(oneSecondOf: number, speed: number): number {
  const pace = createPace()
  let steps = 0

  // a page is seldom new when play starts
  for (let picture = 0; picture < oneSecondOf; picture++) {
    steps += pace.due(5000 + (picture * 1000) / oneSecondOf, speed)
  }

  return steps
}

test('the game runs at its own speed on any screen', () => {
  for (const pictures of [30, 60, 144, 240, 1000]) {
    expect(stepsIn(pictures, 1)).toBeWithin(61, 64)
  }

  expect(stepsIn(60, 0.5)).toBeWithin(30, 33)
})

test('a pause is not caught up on, and a hiccup only a little', () => {
  const pace = createPace()

  pace.due(5000, 1)

  expect(pace.due(5200, 1)).toBe(4)
  expect(pace.due(65_000, 1)).toBe(1)
})

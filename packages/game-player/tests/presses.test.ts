import { expect, test } from 'bun:test'
import type { Button } from '@brawltome/game-core'
import { createPresses } from '../src/game/presses'

const held = (buttons: Button[], tapped: Button[] = []) => ({ buttons, tapped, isNeutralFirst: true })

test('a tap between two pictures is held for one step', () => {
  const presses = createPresses()

  presses.see(held([], ['light']))

  expect([presses.next(), presses.next()]).toEqual([['light'], []])
})

test('a button let go and pressed again between two steps is up for one', () => {
  const presses = createPresses()

  presses.see(held(['right', 'jump'], ['right', 'jump']))
  expect(presses.next()).toEqual(['right', 'jump'])

  presses.see(held(['right', 'jump'], ['jump']))
  expect([presses.next(), presses.next(), presses.next()]).toEqual([['right'], ['right', 'jump'], ['right', 'jump']])
})

test('a direction pressed again with an attack goes with it', () => {
  const presses = createPresses()

  presses.see(held(['right'], ['right', 'jump']))
  presses.next()
  presses.see(held(['right', 'light'], ['right', 'light']))

  expect(presses.next()).toEqual(['right', 'light'])
})

test('what is pressed together with a button that has to go up first waits for it', () => {
  const presses = createPresses()

  presses.see(held(['light'], ['light']))
  presses.next()
  presses.see(held([], ['right', 'light']))

  expect([presses.next(), presses.next(), presses.next()]).toEqual([[], ['right', 'light'], []])
})

test('a controller says only what it holds, and a new press on it counts the same', () => {
  const presses = createPresses()

  presses.see(held(['jump']))
  presses.next()
  presses.see(held([]))
  presses.see(held(['jump']))

  expect([presses.next(), presses.next()]).toEqual([[], ['jump']])
})

test('what was pressed before a start over is no part of what follows, and what is held is', () => {
  const presses = createPresses()

  presses.see(held(['right'], ['right', 'light']))
  presses.clear()

  expect(presses.next()).toEqual(['right'])
})

test('says which buttons went into the game with a step', () => {
  const presses = createPresses()

  const step = () => {
    presses.next()

    return presses.down()
  }

  presses.see(held(['right'], ['right']))
  expect(step()).toEqual([])

  // shorter than a step
  presses.see(held(['right'], ['light']))
  expect([step(), step()]).toEqual([['light'], []])

  presses.see(held(['right', 'jump', 'dodge'], ['jump', 'dodge']))
  expect([step(), step()]).toEqual([['jump', 'dodge'], []])

  // let go and pressed again between two steps
  presses.see(held(['right', 'jump'], ['jump']))
  expect([step(), step()]).toEqual([[], ['jump']])

  presses.clear()
  expect(presses.down()).toEqual([])
})

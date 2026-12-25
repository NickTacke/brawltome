import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { DEFAULT_KEYS } from '../src/input/buttons'
import type { HeldButtons, InputSettings } from '../src/input/held-buttons'
import { listenToButtons } from '../src/input/held-buttons'

let settings: InputSettings
let buttons: HeldButtons

const letAskForPads = (getGamepads: unknown) =>
  Object.defineProperty(navigator, 'getGamepads', { value: getGamepads, configurable: true })

// the browser keeps an empty place for a controller that was pulled out
const plugIn = (...pads: Array<object | null>) => letAskForPads(() => pads)

const padHolding = (pressed: number[], more: object = {}) => ({
  connected: true,
  mapping: 'standard',
  axes: [0, 0],
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })),
  ...more,
})

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  plugIn()
  settings = { keys: DEFAULT_KEYS, isNeutralFirst: true }
  buttons = listenToButtons(() => settings)
})

afterEach(() => buttons.stop())

function press(type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent(type, { code, cancelable: true, ...init })

  window.dispatchEvent(event)

  return event
}

function heldNow(): readonly string[] {
  return buttons.take().buttons
}

test('a tap between two pictures counts for one', () => {
  press('keydown', 'KeyJ')
  press('keyup', 'KeyJ')

  expect(buttons.take()).toEqual({ buttons: [], tapped: ['light'], isNeutralFirst: true })
  expect(buttons.take().tapped).toEqual([])
})

test('a weapon is thrown with a key and its spare', () => {
  for (const code of ['KeyL', 'KeyV']) {
    press('keydown', code)
    expect(heldNow()).toEqual(['throw'])
    press('keyup', code)
  }
})

test.each([
  ['A', 0, ['jump']],
  ['B', 1, ['heavy']],
  ['X', 2, ['light']],
  ['Y', 3, ['heavy']],
  ['LB', 4, ['throw']],
  ['RB', 5, ['throw']],
  ['LT', 6, ['dodge']],
  ['RT', 7, ['dodge']],
  ['View', 8, []],
  ['Menu', 9, []],
])('%s on a controller is the button brawlhalla gives it', (_, index, buttonsHeld) => {
  plugIn(padHolding([index]))
  expect(heldNow()).toEqual(buttonsHeld)
})

test('two controllers and the keyboard play together', () => {
  plugIn(null, padHolding([2]), padHolding([0, 2], { axes: [1, 0] }))
  press('keydown', 'KeyS')

  expect(heldNow().toSorted()).toEqual(['down', 'jump', 'light', 'right'])
})

test('a headset listed first does not silence the controller', () => {
  plugIn(padHolding([], { mapping: '', axes: [], buttons: [] }), padHolding([2]))
  expect(heldNow()).toEqual(['light'])
})

test('a controller without the standard layout only counts when there is no other', () => {
  const unknown = padHolding([0], { mapping: '' })

  plugIn(unknown, padHolding([2]))
  expect(heldNow()).toEqual(['light'])

  plugIn(unknown, padHolding([2], { connected: false }))
  expect(heldNow()).toEqual(['jump'])
})

test('the keyboard plays where controllers are forbidden, and they are asked for once', () => {
  let asked = 0

  letAskForPads(() => {
    asked += 1
    throw new DOMException('disallowed by permissions policy', 'SecurityError')
  })

  press('keydown', 'KeyJ')
  expect(heldNow()).toEqual(['light'])
  expect(heldNow()).toEqual(['light'])
  expect(asked).toBe(1)
})

test('the keyboard plays in a browser without controllers', () => {
  letAskForPads(undefined)
  press('keydown', 'KeyJ')

  expect(heldNow()).toEqual(['light'])
})

test('a key keeps the button it was pressed for when the keys change under it', () => {
  press('keydown', 'KeyW')
  press('keydown', 'ArrowRight')
  expect(new Set(heldNow())).toEqual(new Set(['up', 'right']))

  settings = { keys: { ...DEFAULT_KEYS, up: 'KeyT' }, isNeutralFirst: false }
  expect(buttons.take().isNeutralFirst).toBe(false)

  press('keyup', 'KeyW')
  press('keyup', 'ArrowRight')
  expect(heldNow()).toEqual([])
})

test('the browser keeps its own shortcuts', () => {
  expect(press('keydown', 'KeyD', { metaKey: true }).defaultPrevented).toBe(false)
  expect(press('keydown', 'KeyD', { ctrlKey: true }).defaultPrevented).toBe(false)
  expect(press('keydown', 'KeyD').defaultPrevented).toBe(true)
})

test('what is typed in a field is not for the game', () => {
  document.body.innerHTML = '<input id="field" /><input id="volume" type="range" />'

  const pressOn = (selector: string) =>
    document
      .querySelector(selector)
      ?.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true, composed: true }))

  pressOn('#field')
  expect(buttons.take()).toMatchObject({ buttons: [], tapped: [] })

  pressOn('#volume')
  expect(buttons.take().buttons).toEqual(['right'])
})

test('a key let go while a modifier is down is let go', () => {
  press('keydown', 'KeyD')
  press('keyup', 'KeyD', { ctrlKey: true })
  expect(heldNow()).toEqual([])
})

test('command let go lets go of everything, as a mac says nothing of the other keys', () => {
  press('keydown', 'KeyD')
  press('keydown', 'MetaLeft', { metaKey: true })
  press('keyup', 'MetaLeft')
  expect(heldNow()).toEqual([])
})

test('a modifier can be one of the keys', () => {
  settings = { keys: { ...DEFAULT_KEYS, dodge: 'ControlLeft' }, isNeutralFirst: true }

  press('keydown', 'ControlLeft', { ctrlKey: true })
  press('keydown', 'KeyD', { ctrlKey: true })
  expect(new Set(heldNow())).toEqual(new Set(['dodge', 'right']))
})

test('nothing is held once the page is left or the player stops', () => {
  press('keydown', 'KeyD')
  window.dispatchEvent(new Event('blur'))
  expect(heldNow()).toEqual([])

  buttons.stop()
  press('keydown', 'KeyJ')
  expect(buttons.take()).toMatchObject({ buttons: [], tapped: [] })
})

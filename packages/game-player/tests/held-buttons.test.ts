import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { DEFAULT_KEYS } from '../src/input/buttons'
import type { HeldButtons, InputSettings } from '../src/input/held-buttons'
import { listenToButtons } from '../src/input/held-buttons'

let settings: InputSettings
let buttons: HeldButtons

const plugIn = (...pads: object[]) =>
  Object.defineProperty(navigator, 'getGamepads', { value: () => pads, configurable: true })

beforeAll(() => {
  GlobalRegistrator.register({ url: 'http://site.test/' })
  plugIn()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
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

test('a weapon is thrown with a key, its spare and a controller', () => {
  for (const code of ['KeyL', 'KeyV']) {
    press('keydown', code)
    expect(heldNow()).toEqual(['throw'])
    press('keyup', code)
  }

  const pressed = Array.from({ length: 16 }, (_, index) => ({ pressed: index === 1 }))

  plugIn({ connected: true, axes: [0, 0], buttons: pressed })
  expect(heldNow()).toEqual(['throw'])
  plugIn()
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

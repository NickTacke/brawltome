import { afterEach, expect, test } from 'bun:test'
import { mayPreload } from '../src/ui/visitor'

const nativeMatchMedia = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')

afterEach(() => {
  Reflect.deleteProperty(navigator, 'connection')
  Reflect.deleteProperty(globalThis, 'matchMedia')

  if (nativeMatchMedia) {
    Object.defineProperty(globalThis, 'matchMedia', nativeMatchMedia)
  }
})

function visitWith({ isPhone = false, connection }: { isPhone?: boolean; connection?: { saveData: boolean } }): void {
  Object.defineProperty(globalThis, 'matchMedia', { value: () => ({ matches: isPhone }), configurable: true })
  Object.defineProperty(navigator, 'connection', { value: connection, configurable: true })
}

test('only a computer that may use data loads the game before a click', () => {
  visitWith({})
  expect(mayPreload()).toBe(true)

  visitWith({ connection: { saveData: false } })
  expect(mayPreload()).toBe(true)

  visitWith({ connection: { saveData: true } })
  expect(mayPreload()).toBe(false)

  visitWith({ isPhone: true })
  expect(mayPreload()).toBe(false)
})

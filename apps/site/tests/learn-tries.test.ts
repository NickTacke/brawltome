import { describe, expect, test } from 'bun:test'
import { createTriesStore, triesOf, triesText } from '../src/components/learn/tries/tries'

function keptIn(kept: Map<string, string>) {
  return () => ({
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
  })
}

describe('the last tries', () => {
  test('are ten, and an eleventh pushes the oldest out', () => {
    const store = createTriesStore(keptIn(new Map()))

    store.add('recover', false)

    for (let count = 0; count < 9; count++) {
      store.add('recover', true)
    }

    expect(triesText(triesOf(store.now(), 'recover'))).toBe('9 of 10')

    store.add('recover', true)
    expect(triesText(triesOf(store.now(), 'recover'))).toBe('10 of 10')
  })

  test('are kept for the next visit, each under its own name', () => {
    const kept = new Map<string, string>()
    const store = createTriesStore(keptIn(kept))

    store.add('recover', true)
    store.add('punish', false)

    const later = createTriesStore(keptIn(kept)).now()

    expect(later.last).toBe('punish')
    expect(triesText(triesOf(later, 'recover'))).toBe('1 of 1')
    expect(triesText(triesOf(later, 'dodge-read'))).toBe('')
  })

  test('start empty over something else under their name', () => {
    const broken = createTriesStore(() => ({ getItem: () => '{"last":3}', setItem: () => {} }))

    expect(broken.now()).toEqual({ last: null, tries: {} })
  })

  test('last as long as the page in a browser that keeps nothing', () => {
    const refusing = createTriesStore(() => {
      throw new Error('blocked')
    })

    refusing.add('recover', true)

    expect(triesText(triesOf(refusing.now(), 'recover'))).toBe('1 of 1')
  })

  test('tell the page about each', () => {
    const store = createTriesStore(keptIn(new Map()))
    let told = 0

    const leave = store.subscribe(() => told++)

    store.add('recover', true)
    leave()
    store.add('recover', true)

    expect(told).toBe(1)
  })
})

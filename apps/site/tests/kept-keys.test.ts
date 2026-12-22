import { describe, expect, test } from 'bun:test'
import { keysOf, noKeys } from '../src/components/matches/list/kept-keys'
import type { ListMatch } from '../src/components/matches/matches-model'

// only the id matters to a key
const match = (id: string) => ({ id }) as ListMatch

describe('the keys of matches grouped together', () => {
  const group = (text: string) => ({ matches: text.split(' ').map(match) })

  test('stay when older and newer matches join', () => {
    const before = keysOf([group('c d'), group('e')], noKeys)
    const after = keysOf([group('n'), group('a b c d'), group('e f g')], before.kept)

    expect(after.keys.slice(1)).toEqual(before.keys)
    expect(new Set(after.keys).size).toBe(3)
  })

  test('are never shared by the two halves of a group that split', () => {
    const before = keysOf([group('a b')], noKeys)
    const after = keysOf([group('a'), group('b')], before.kept)

    expect(after.keys[0]).toBe(before.keys[0] ?? '')
    expect(after.keys[1]).not.toBe(after.keys[0])
  })
})

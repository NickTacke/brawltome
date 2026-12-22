import { describe, expect, test } from 'bun:test'
import { Route } from '../src/routes/matches'

const { validateSearch } = Route.options

function read(search: Record<string, unknown>) {
  return validateSearch && 'parse' in validateSearch ? validateSearch.parse(search) : null
}

describe('the matches address', () => {
  test('names each list a visitor can pick, and the queue', () => {
    for (const list of ['yours', 'everyone', 'older']) {
      expect(read({ list, queue: '2v2' })).toEqual({ list, queue: '2v2' })
    }
  })

  test('has the text searched for, as far as it can be searched for', () => {
    const letters = 'a b c d e f g h i j k l'.split(' ')

    expect(read({ q: '  kelpo   mammoth ' })).toEqual({ q: 'kelpo mammoth' })
    // the router doesn’t read these as text
    expect(read({ q: 123 })).toEqual({ q: '123' })
    expect(read({ q: 'kel\0po' })).toEqual({ q: 'kel po' })
    expect(read({ q: true })).toEqual({ q: 'true' })
    expect(read({ q: null })).toEqual({ q: 'null' })
    expect(read({ q: letters.join(' ') })).toEqual({ q: letters.slice(0, 6).join(' ') })
    expect(read({ q: 'a'.repeat(300) })).toEqual({ q: 'a'.repeat(100) })
    expect(read({ q: ' ' })).toEqual({})
  })

  test('drops what it doesn’t know', () => {
    expect(read({ list: 'theirs', queue: '3v3', q: ['a'] })).toEqual({})
  })
})

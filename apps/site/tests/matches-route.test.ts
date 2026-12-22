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

  test('drops what it doesn’t know', () => {
    expect(read({ list: 'theirs', queue: '3v3' })).toEqual({})
  })
})

import { describe, expect, test } from 'bun:test'
import { Route } from '../src/routes/match.$id'

const { validateSearch } = Route.options

function read(search: Record<string, unknown>) {
  return typeof validateSearch === 'function' ? validateSearch(search) : null
}

describe('the match address', () => {
  test('says nothing extra for the page everyone gets', () => {
    expect(read({})).toEqual({})
    expect(read({ page: 'new', player: 'other' })).toEqual({})
  })

  test('asks for the old page and for the viewer apart from each other', () => {
    expect(read({ page: 'old' })).toEqual({ page: 'old' })
    expect(read({ player: 'viewer' })).toEqual({ player: 'viewer' })
    expect(read({ page: 'old', player: 'viewer' })).toEqual({ page: 'old', player: 'viewer' })
  })
})

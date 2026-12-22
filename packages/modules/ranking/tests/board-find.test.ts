import { describe, expect, test } from 'bun:test'
import { parseBoardFind } from '../domain/board-find'

describe('parseBoardFind', () => {
  test('reads up to three digits as a place and four as a rating', () => {
    expect(parseBoardFind('60')).toEqual({ name: '60', place: 60, rating: null })
    expect(parseBoardFind('2300')).toEqual({ name: '2300', place: null, rating: 2300 })
  })

  test('reads any number after a # as a place', () => {
    expect(parseBoardFind('#7')).toMatchObject({ place: 7, rating: null })
    expect(parseBoardFind('#2300')).toMatchObject({ place: 2300, rating: null })
  })

  test('reads everything else as a name only', () => {
    for (const name of ['ada', '12ada', '#', '12345']) {
      expect(parseBoardFind(name)).toEqual({ name, place: null, rating: null })
    }
  })
})

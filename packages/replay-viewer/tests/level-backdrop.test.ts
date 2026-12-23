// who holds the backdrop of a match, and until when
import { describe, expect, test } from 'bun:test'
import type { Backdrop } from '../src/brawltome-art/backdrop'
import { levelBackdrop } from '../src/brawltome-art/level-backdrop'

function backdropOf() {
  const sheet = { isClosed: false, close: () => void (sheet.isClosed = true) }

  const backdrop: Backdrop = {
    sheets: [sheet as never],
    elements: [],
    ticksPerStep: 1,
    picture: undefined,
    pieces: undefined,
  }

  return { sheet, backdrop }
}

describe('the backdrop of a match', () => {
  test('is held until the match is left, and then given back', async () => {
    const { sheet, backdrop } = backdropOf()
    const level = levelBackdrop()
    const match = new AbortController()

    await level.follow(async () => backdrop, match.signal)

    expect(level.shown()).toBe(backdrop)

    match.abort()

    expect(level.shown()).toBeUndefined()
    expect(sheet.isClosed).toBe(true)
  })

  test('is given back at once when it comes after the match was left', async () => {
    const { sheet, backdrop } = backdropOf()
    const level = levelBackdrop()
    const match = new AbortController()
    const arrival = Promise.withResolvers<Backdrop>()
    const following = level.follow(() => arrival.promise, match.signal)

    match.abort()
    arrival.resolve(backdrop)
    await following

    expect(level.shown()).toBeUndefined()
    expect(sheet.isClosed).toBe(true)
  })

  test('gives way to the one of the next match, which the last one ending leaves alone', async () => {
    const [first, second] = [backdropOf(), backdropOf()]
    const level = levelBackdrop()
    const [firstMatch, secondMatch] = [new AbortController(), new AbortController()]

    await level.follow(async () => first.backdrop, firstMatch.signal)
    await level.follow(async () => second.backdrop, secondMatch.signal)
    firstMatch.abort()

    expect(level.shown()).toBe(second.backdrop)
    expect([first.sheet.isClosed, second.sheet.isClosed]).toEqual([true, false])
  })
})

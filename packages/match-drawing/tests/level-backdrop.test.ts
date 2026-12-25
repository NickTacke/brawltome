// who holds the backdrop of a match, and until when
import { describe, expect, test } from 'bun:test'
import type { Backdrop } from '../src/brawltome-art/backdrop'
import { backdropAfter, levelBackdrop } from '../src/brawltome-art/level-backdrop'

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

describe('the loads of a backdrop', () => {
  const never = () => new Promise<undefined>(() => {})

  test('take the last match off the canvas, before the next one is there', async () => {
    const { backdrop } = backdropOf()
    const level = levelBackdrop()
    const { signal } = new AbortController()

    await level.follow(async () => backdrop, signal)
    void level.follow(never, signal)

    expect(level.shown()).toBeUndefined()
  })

  test('are under way until the last one has ended, whatever ends before it', async () => {
    const level = levelBackdrop()
    const { signal } = new AbortController()
    const first = Promise.withResolvers<undefined>()
    const following = level.follow(() => first.promise, signal)

    void level.follow(never, signal)
    first.resolve(undefined)
    await following

    expect(level.isComing()).toBe(true)
  })
})

// a match whose art has its level, while its stand-in is still at it
describe('the backdrop of the art of a match', () => {
  const waitMs = 5

  function matchWithBoth() {
    const [early, own] = [backdropOf(), backdropOf()]
    const arrival = Promise.withResolvers<Backdrop>()
    const standIn = levelBackdrop()
    const match = new AbortController()

    void standIn.follow(() => arrival.promise, match.signal)

    return { early, own, arrival, match, art: backdropAfter(standIn, waitMs) }
  }

  test('is its own when the stand-in is held up', async () => {
    const { own, match, art } = matchWithBoth()
    const following = art.follow(async () => own.backdrop, match.signal)

    expect(art.isComing()).toBe(true)

    await following

    expect(art.shown()).toBe(own.backdrop)
    expect(art.isComing()).toBe(false)

    match.abort()

    expect(art.shown()).toBeUndefined()
    expect(own.sheet.isClosed).toBe(true)
  })

  test('is left to the stand-in for a while first', async () => {
    const { early, arrival, match, art } = matchWithBoth()
    let loads = 0

    const following = art.follow(async () => {
      loads++

      return undefined
    }, match.signal)

    arrival.resolve(early.backdrop)
    await following

    expect(art.shown()).toBe(early.backdrop)
    expect(loads).toBe(0)
  })

  test('goes back once the stand-in has one after all', async () => {
    const { early, own, arrival, match, art } = matchWithBoth()

    await art.follow(async () => own.backdrop, match.signal)
    arrival.resolve(early.backdrop)
    await Bun.sleep(1)

    expect(art.shown()).toBe(early.backdrop)
    expect([early.sheet.isClosed, own.sheet.isClosed]).toEqual([false, true])
  })

  test('is no longer loaded once the stand-in has one', async () => {
    const { early, own, arrival, match, art } = matchWithBoth()
    const started = Promise.withResolvers<AbortSignal>()
    const ownArrival = Promise.withResolvers<Backdrop>()

    const following = art.follow((signal) => {
      started.resolve(signal)

      return ownArrival.promise
    }, match.signal)

    const signal = await started.promise

    arrival.resolve(early.backdrop)
    await Bun.sleep(1)

    expect(signal.aborted).toBe(true)
    expect(art.isComing()).toBe(false)

    ownArrival.resolve(own.backdrop)
    await following

    expect(own.sheet.isClosed).toBe(true)
  })

  test('is not loaded for a match that was left by then', async () => {
    const { match, art } = matchWithBoth()
    let loads = 0

    match.abort()

    const following = art.follow(async () => {
      loads++

      return undefined
    }, match.signal)

    await expect(following).rejects.toThrow()
    expect(loads).toBe(0)
  })
})

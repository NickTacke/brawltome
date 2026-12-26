import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import { clipOfDrop, clipOfHit, clipOfKo, clipOfOpening, haltOf } from '../src/components/match/page/clips/clip'
import type { Pointed } from '../src/components/match/page/clips/pointing'
import { CLOSE_AFTER_MS, createPointing, OPEN_AFTER_MS } from '../src/components/match/page/clips/pointing'
import type { MatchStory, StoryKo, StoryOpening } from '../src/components/match/page/match-story'

const hits = [0, 400, 900].map((offsetMs) => ({ code: 'nAir', weapon: 'Sword', damage: 10, offsetMs, isTrue: false }))

const opening: StoryOpening = {
  index: 3,
  attacker: 1,
  target: 2,
  startMs: 5000,
  endMs: 5900,
  damage: 30,
  damageFrom: 150,
  hits,
}

const ko: StoryKo = {
  timeMs: 7000,
  victim: 2,
  killer: 1,
  isByTeammate: false,
  damage: 180,
  code: 'nAir',
  weapon: 'Sword',
  opening,
  lastOpening: opening,
  flightFromMs: 5900,
}

const story = { openings: [opening], kos: [ko] } as unknown as MatchStory

describe('a clip', () => {
  test('runs from the first hit to the end of the string', () => {
    const clip = clipOfOpening({ ...story, kos: [] }, opening)

    expect([clip.startMs, clip.endMs, clip.damage]).toEqual([5000, 5900, 30])
  })

  test('runs on to the KO when it took the stock', () => {
    expect(clipOfOpening(story, opening).endMs).toBe(7000)
    expect(clipOfKo(story, ko)).toEqual({ ...clipOfOpening(story, opening), haltMs: ko.flightFromMs })
  })

  test('is halted on its first hit, and a KO on the hit that took the stock, or on the fall', () => {
    expect(haltOf(clipOfOpening(story, opening))).toBe(opening.startMs)
    expect(haltOf(clipOfKo(story, ko))).toBe(5900)
    expect(haltOf(clipOfKo(story, { ...ko, opening: null, killer: null }))).toBe(6920)
  })

  test('starts at the last hit for a KO no opening is credited with', () => {
    const clip = clipOfKo(story, { ...ko, opening: null, killer: null })

    expect([clip.startMs, clip.endMs, clip.slots]).toEqual([5900, 7000, [2]])
  })

  test('of a dropped follow-up runs on to when it should have hit', () => {
    const run = { attacker: 1, startMs: 3000, endMs: 3100, targets: [2], hits: hits.slice(0, 1), damage: 10, kos: [] }
    const whole = { ...run, lastBlows: new Map(), lastLanding: { step: 187, lastStep: 193, damage: 10, blows: [] } }
    const drop = { run: whole, after: 'sLight', code: 'sAir', lateSteps: 2 }

    expect(clipOfDrop(story, { ...drop, hitMs: 3700 })).toMatchObject({ startMs: 3000, endMs: 3700, damage: 10 })
    expect(clipOfDrop(story, { ...drop, hitMs: 3050 }).endMs).toBe(3100)
  })

  test('of a hit on a teammate stays with that move', () => {
    const hit = { timeMs: 5400, lastMs: 5600, attacker: 1, target: 3, code: 'nAir', weapon: 'Sword', damage: 10 }
    const clip = clipOfHit(hit)

    expect([clip.slots, clip.startMs, clip.endMs, clip.damage]).toEqual([[1, 3], 5400, 5600, 10])
  })
})

describe('pointing at marks', () => {
  const calls: Array<string | null> = []

  const pointedAt = (name: string, isByKey = false) =>
    ({ clips: [], mark: name, place: 'screen', isByKey }) as unknown as Pointed

  const nameOf = (pointed: Pointed | null) => (pointed ? String(pointed.mark) : null)
  let control = createPointing(() => {})

  beforeEach(() => {
    jest.useFakeTimers()
    calls.length = 0
    control = createPointing((pointed) => calls.push(nameOf(pointed)))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('counts after a short rest on a mark, and not for a pointer passing by', () => {
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS - 1)
    control.leave()
    jest.advanceTimersByTime(1000)

    expect(calls).toEqual([])

    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)

    expect(calls).toEqual(['a'])
  })

  test('does not wait for a tap', () => {
    control.enter(pointedAt('tapped'), 0)

    expect(calls).toEqual(['tapped'])
  })

  test('does not start its wait again for a pointer that moves on over the mark', () => {
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS - 1)
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(1)

    expect(calls).toEqual(['a'])

    control.enter(pointedAt('a'))

    expect(calls).toEqual(['a'])
  })

  test('comes back to a mark the pointer left and returned to before it ended', () => {
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.leave()
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(CLOSE_AFTER_MS * 2)

    expect(calls).toEqual(['a', 'a'])
  })

  test('goes on to the next mark after the same short rest, with no end in between', () => {
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.leave()
    control.enter(pointedAt('crossed'))
    jest.advanceTimersByTime(OPEN_AFTER_MS - 1)
    control.enter(pointedAt('b'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)

    expect(calls).toEqual(['a', 'b'])

    control.leave()
    jest.advanceTimersByTime(CLOSE_AFTER_MS)

    expect(calls).toEqual(['a', 'b', null])
  })

  test('ends when the page scrolls under the pointer, and stays for a mark reached by key', () => {
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.scrolled()

    expect(calls).toEqual(['a', null])

    // the pointer has not left the mark, so its next move is what enters it again
    control.enter(pointedAt('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)

    expect(calls).toEqual(['a', null, 'a'])

    control.close()
    calls.length = 0

    // focus scrolls the mark into view before it counts
    control.enter(pointedAt('b', true))
    control.scrolled()
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.scrolled()

    expect(calls).toEqual(['b'])
  })
})

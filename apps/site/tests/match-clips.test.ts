import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import {
  clipOfDrop,
  clipOfHabit,
  clipOfHit,
  clipOfKo,
  clipOfOpening,
  clipOfSwing,
  landedAt,
  loopOf,
  paceAt,
} from '../src/components/match/page/clips/clip'
import type { MiniShown } from '../src/components/match/page/clips/mini-control'
import { CLOSE_AFTER_MS, createMiniControl, OPEN_AFTER_MS } from '../src/components/match/page/clips/mini-control'
import { placeMini } from '../src/components/match/page/clips/mini-place'
import type { MatchStory, StoryKo, StoryOpening } from '../src/components/match/page/match-story'

const hits = [0, 400, 900].map((offsetMs) => ({ code: 'nair', weapon: 'Sword', damage: 10, offsetMs, isTrue: false }))

const opening: StoryOpening = {
  index: 3,
  attacker: 1,
  target: 2,
  startMs: 5000,
  endMs: 5900,
  damage: 30,
  cause: 'clean',
  startStep: 500,
  damageFrom: 150,
  hits,
}

const ko: StoryKo = {
  timeMs: 7000,
  victim: 2,
  killer: 1,
  isByTeammate: false,
  damage: 180,
  code: 'nair',
  weapon: 'Sword',
  opening,
  lastOpening: opening,
  flightFromMs: 5900,
}

const story = { openings: [opening], kos: [ko] } as unknown as MatchStory

describe('a clip', () => {
  test('runs from just before the first hit to the end of the string', () => {
    const clip = clipOfOpening({ ...story, kos: [] }, opening)
    const { fromMs, toMs } = loopOf(clip)

    expect([clip.startMs, clip.endMs, clip.damage]).toEqual([5000, 5900, 30])
    expect(fromMs).toBeLessThan(5000)
    expect(toMs).toBeGreaterThan(5900)
    expect(loopOf({ ...clip, startMs: 100 }).fromMs).toBe(0)
  })

  test('slows down for the hit that takes a stock, and for no other', () => {
    const clip = clipOfKo(story, ko)

    expect(paceAt(clip, 5000)).toBe(1)
    expect(paceAt(clip, ko.flightFromMs)).toBeLessThan(1)
    expect(paceAt(clip, 6500)).toBe(1)
    expect(paceAt({ ...clip, ko: null }, ko.flightFromMs)).toBe(1)
  })

  test('runs on to the KO when it took the stock', () => {
    expect(clipOfOpening(story, opening).endMs).toBe(7000)
    expect(clipOfKo(story, ko)).toEqual(clipOfOpening(story, opening))
  })

  test('of one attack plays what is left of its string, or only who swung when it missed', () => {
    const swing = { timeMs: 5400, attacker: 1, targets: [2], victims: [], code: 'nair', weapon: 'Sword', damage: 10 }
    const landed = clipOfSwing(story, swing)
    const missed = clipOfSwing(story, { ...swing, targets: [], damage: 0 })

    expect([landed.startMs, landed.endMs, landed.damage]).toEqual([5400, 7000, 20])
    expect(landed.hits.map((hit) => hit.offsetMs)).toEqual([0, 500])
    expect([missed.slots, missed.hits, missed.label]).toEqual([[1], [], 'nair missed'])
  })

  test('of an attack in no opening on that enemy is the hit alone', () => {
    const hit = { timeMs: 5400, attacker: 1, targets: [3], victims: [], code: 'nair', weapon: 'Sword', damage: 10 }

    expect(clipOfSwing(story, hit)).toMatchObject({ startMs: 5400, endMs: 5400, slots: [1, 3], damage: 10, ko: null })
  })

  test('of an attack on two enemies has both in the picture and runs to the KO of either', () => {
    const swing = {
      timeMs: 5400,
      attacker: 1,
      targets: [3, 2],
      victims: [2],
      code: 'nair',
      weapon: 'Sword',
      damage: 20,
    }

    expect(clipOfSwing(story, swing)).toMatchObject({ startMs: 5400, endMs: 7000, slots: [1, 3, 2], ko })
  })

  test('starts at the last hit for a KO no opening is credited with', () => {
    const clip = clipOfKo(story, { ...ko, opening: null, killer: null })

    expect([clip.startMs, clip.endMs, clip.slots]).toEqual([5900, 7000, [2]])
  })

  test('of a dropped follow-up runs on to when it should have hit', () => {
    const run = { attacker: 1, startMs: 3000, endMs: 3100, targets: [2], hits: hits.slice(0, 1), damage: 10, kos: [] }
    const whole = { ...run, lastBlows: new Map(), lastLanding: { step: 187, lastStep: 193, damage: 10, blows: [] } }
    const drop = { run: whole, after: 'slight', code: 'sair', lateSteps: 2 }

    expect(clipOfDrop(story, { ...drop, hitMs: 3700 })).toMatchObject({ startMs: 3000, endMs: 3700, damage: 10 })
    expect(clipOfDrop(story, { ...drop, hitMs: 3050 }).endMs).toBe(3100)
  })

  test('of a hit on a teammate stays with that move', () => {
    const hit = { timeMs: 5400, lastMs: 5600, attacker: 1, target: 3, code: 'nair', weapon: 'Sword', damage: 10 }
    const clip = clipOfHit(hit)

    expect([clip.slots, clip.startMs, clip.endMs, clip.damage]).toEqual([[1, 3], 5400, 5600, 10])
  })

  test('of a habit starts with the habit, and its hits keep their time', () => {
    const moment = { timeMs: 4500, option: 'missed', costDamage: 30, costStep: null }
    const clip = clipOfHabit(story, moment, 2, opening)

    expect([clip.startMs, clip.endMs]).toEqual([4500, 7000])
    expect([landedAt(clip, 4900), landedAt(clip, 5000), landedAt(clip, 5450)]).toEqual([0, 1, 2])
    expect(clipOfHabit(story, moment, 2, null).label).toBe('Punished')
  })

  test('knows which of its hits have landed', () => {
    const clip = clipOfOpening(story, opening)

    expect([landedAt(clip, 4900), landedAt(clip, 5000), landedAt(clip, 5450)]).toEqual([0, 1, 2])
  })
})

describe('the mini player', () => {
  const calls: Array<string | null> = []
  const shownOf = (name: string, atX: number | null = 10) => ({ clips: [], mark: name, atX }) as unknown as MiniShown
  const nameOf = (shown: MiniShown | null) => (shown ? String(shown.mark) : null)
  let control = createMiniControl(() => {})

  beforeEach(() => {
    jest.useFakeTimers()
    calls.length = 0
    control = createMiniControl((shown) => calls.push(nameOf(shown)))
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('opens after a short rest on a mark, and not for a pointer passing by', () => {
    control.enter(shownOf('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS - 1)
    control.leave()
    jest.advanceTimersByTime(1000)

    expect(calls).toEqual([])

    control.enter(shownOf('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)

    expect(calls).toEqual(['a'])
  })

  test('goes from one mark to the next without closing', () => {
    control.enter(shownOf('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.leave()
    jest.advanceTimersByTime(CLOSE_AFTER_MS - 1)
    control.enter(shownOf('b'))
    jest.advanceTimersByTime(1000)

    expect(calls).toEqual(['a', 'b'])

    control.leave()
    jest.advanceTimersByTime(CLOSE_AFTER_MS)

    expect(calls).toEqual(['a', 'b', null])
  })

  test('closes when the page scrolls under the pointer, and goes along with a mark reached by key', () => {
    control.enter(shownOf('a'))
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.scrolled()

    expect(calls).toEqual(['a', null])

    // focus scrolls the mark into view before the picture opens
    control.enter(shownOf('b', null))
    control.scrolled()
    jest.advanceTimersByTime(OPEN_AFTER_MS)
    control.scrolled()

    expect(calls).toEqual(['a', null, 'b', 'b'])
  })
})

describe('the place of the mini player', () => {
  const size = { width: 400, height: 300 }
  const screen = { width: 1900, height: 1000 }

  test('is above the mark, centred on the pointer', () => {
    const mark = { left: 500, top: 600, right: 700, bottom: 620, atX: 600 }

    expect(placeMini(mark, size, screen)).toEqual({ left: 400, top: 290 })
  })

  test('stays on the screen at its sides, and goes under a mark near its top', () => {
    const mark = { left: 0, top: 100, right: 60, bottom: 120, atX: 20 }

    expect(placeMini(mark, size, screen)).toEqual({ left: 8, top: 130 })
  })

  test('is beside a mark too tall for either, on the side with more room', () => {
    const mark = { left: 100, top: 200, right: 500, bottom: 800, atX: 300 }

    expect(placeMini(mark, size, screen)).toEqual({ left: 510, top: 350 })
    expect(placeMini({ ...mark, left: 1200, right: 1600 }, size, screen)).toEqual({ left: 790, top: 350 })
  })
})

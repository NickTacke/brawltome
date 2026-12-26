import { describe, expect, test } from 'bun:test'
import type { Clip } from '../src/components/match/page/clips/clip'
import { inTurn, piecesOf } from '../src/components/match/page/film/film-pieces'
import { isOver, landedAt, planOf, progressOf, tick } from '../src/components/match/page/film/pace'
import { createPlaying } from '../src/components/match/page/film/playing'
import type { StoryKo } from '../src/components/match/page/match-story'

const hitAt = (offsetMs: number) => ({ code: 'nAir', weapon: 'Sword', damage: 10, offsetMs, isTrue: false })

const string: Clip = {
  key: 'string',
  startMs: 5000,
  endMs: 5900,
  slots: [1, 2],
  attacker: 1,
  hits: [hitAt(0), hitAt(400), hitAt(900)],
  damage: 30,
  ko: null,
}

const oneHit: Clip = { ...string, key: 'hit', endMs: 5000, hits: [hitAt(0)] }
const ko = { timeMs: 7000, flightFromMs: 5900, victim: 2, killer: 1 } as StoryKo
const kill: Clip = { ...string, key: 'kill', endMs: 7000, ko }

describe("a film's plan", () => {
  test('starts a moment before the first hit, and never before the match', () => {
    expect(planOf(string).fromMs).toBe(4100)
    expect(planOf({ ...string, startMs: 100 }).fromMs).toBe(0)
  })

  test('runs past the last hit, and past a KO far enough for the burst at the edge to be over', () => {
    expect(planOf(string).toMs).toBe(7000)
    expect(planOf(kill).toMs).toBe(8600)
    // the last stock ends the match, and nothing moves after it
    expect(planOf(kill, 7200).toMs).toBe(7200)
  })
})

describe("a film's hits", () => {
  test('knows which hits have landed', () => {
    expect([landedAt(string, 4900), landedAt(string, 5000), landedAt(string, 5450)]).toEqual([0, 1, 2])
  })
})

describe("a film's clock", () => {
  test('moves the match on at its own speed, through its hits and its KO too', () => {
    const plan = planOf(kill)

    for (const atMs of [4800, 5000, ko.flightFromMs, ko.timeMs]) {
      expect(tick(plan, atMs, 20)).toBe(atMs + 20)
    }
  })

  test('is over the moment it reaches its end, with no picture that stands still', () => {
    const plan = planOf(oneHit)

    expect(isOver(plan, plan.toMs - 5)).toBe(false)
    expect(tick(plan, plan.toMs - 5, 20)).toBe(plan.toMs)
    expect(isOver(plan, plan.toMs)).toBe(true)
  })

  test('goes from 0 to 1 over one showing', () => {
    const plan = planOf(oneHit)
    const middleMs = (plan.fromMs + plan.toMs) / 2

    expect([plan.fromMs, middleMs, plan.toMs].map((atMs) => progressOf(plan, atMs))).toEqual([0, 0.5, 1])
  })
})

describe("a film's progress line", () => {
  test('has a piece per clip: the ones played, the one playing, the ones that wait', () => {
    expect(piecesOf(3, 1).map(({ state }) => state)).toEqual(['played', 'playing', 'waiting'])
    expect(piecesOf(2, null).map(({ state }) => state)).toEqual(['waiting', 'waiting'])
  })

  test('is one piece for one clip, or for none', () => {
    expect(piecesOf(1, 0)).toEqual([{ place: 0, state: 'playing' }])
    expect(piecesOf(0, null)).toHaveLength(1)
  })
})

describe('clips that take turns', () => {
  test('go round, each after the one before has ended', () => {
    expect([0, 1, 2, 3, 4].map((ended) => inTurn(3, ended))).toEqual([0, 1, 2, 0, 1])
  })

  test('stay on the first when there is one or none', () => {
    expect([inTurn(1, 5), inTurn(0, 5)]).toEqual([0, 0])
  })
})

describe('the films of a page', () => {
  test('play one at a time: the one that came last, and the one before again once it has left', () => {
    const { sit } = createPlaying()
    const card = sit()

    expect(card.isOn()).toBe(true)

    const film = sit()

    expect([card.isOn(), film.isOn()]).toEqual([false, true])

    film.leave()

    expect(card.isOn()).toBe(true)

    card.leave()

    expect(sit().isOn()).toBe(true)
  })
})

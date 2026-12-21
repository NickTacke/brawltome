import { describe, expect, test } from 'bun:test'
import { matchPlayersOf } from '../src/components/match/match-players'
import { landedAt } from '../src/components/match/page/clips/clip'
import type { StoryOpening } from '../src/components/match/page/match-story'
import { killingHitsOf, readMatchStory } from '../src/components/match/page/match-story'
import type { MatchReplay } from '../src/components/match/page/replay/match-replay'
import type { TeamHit } from '../src/components/match/page/replay/team-hits'
import { chanceCountOf, earlyKosOf, killDamage, readKillChances } from '../src/components/match/page/stats/kill-chances'
import { rangeEndOf, readRangeRows } from '../src/components/match/page/stats/kill-range'
import { bestStringOf, readMatchNumbers } from '../src/components/match/page/stats/match-numbers'
import { clipOfBest } from '../src/components/match/page/stats/NumberFigures'
import { killDiOf, readStockEnds } from '../src/components/match/page/stats/stock-ends'
import { readTeamDamage } from '../src/components/match/page/stats/team-damage'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const story = readMatchStory(insights)
const players = matchPlayersOf(insights)

describe('the match in numbers', () => {
  test("holds each player's own number and the most of them", () => {
    const { rows, most } = readMatchNumbers(players, story)
    const numbers = rows.map((row) => row.numbers)
    const dealt = players.map(({ player }) => player.damageDealt)

    expect(numbers.map(({ damage }) => damage)).toEqual(dealt)
    expect(most.damage).toBe(Math.max(...dealt))
    expect(numbers.map(({ kos }) => kos.length)).toEqual(players.map(({ player }) => player.kos))
  })

  test('counts a string only from its second hit', () => {
    for (const { slot } of players) {
      const best = bestStringOf(story, slot)
      const own = story.openings.filter((opening) => opening.attacker === slot && opening.hits.length > 1)

      expect(best?.damage ?? 0).toBe(Math.max(0, ...own.map((opening) => opening.damage)))
    }
  })

  test('adds what a string did to a second enemy, and leaves out what came after it', () => {
    const [first] = story.openings

    if (!first) {
      throw new Error('the fixture has no opening')
    }

    const hits = [1, 2].map((damage) => ({ code: 'dsig', weapon: 'Fists', damage, offsetMs: 0, isTrue: false }))
    const opening = { ...first, attacker: 1, target: 2, startMs: 1000, endMs: 3000, damage: 60, hits }

    const openings = [
      opening,
      { ...opening, target: 4, startMs: 2000, damage: 50 },
      { ...opening, target: 4, startMs: 5000, endMs: 6000, damage: 70 },
    ]

    expect(bestStringOf({ ...story, openings }, 1)).toMatchObject({ opening, targets: [2, 4], damage: 110 })
  })

  test('shows every move behind its damage, and one that hit both enemies once', () => {
    const [first] = story.openings

    if (!first) {
      throw new Error('the fixture has no opening')
    }

    const hitOf = (code: string, damage: number, offsetMs: number) => ({
      code,
      weapon: 'Axe',
      damage,
      offsetMs,
      isTrue: false,
    })

    const both = { ...first, attacker: 1, startMs: 1000 }
    const onOne = [hitOf('nlight', 10, 0), hitOf('dlight', 12, 900)]
    const onOther = [hitOf('nlight', 10, 16), hitOf('nsig', 20, 1800)]

    const openings = [
      { ...both, target: 2, endMs: 1900, damage: 22, hits: onOne },
      { ...both, target: 4, endMs: 2800, damage: 30, hits: onOther },
    ]

    const best = bestStringOf({ ...story, openings }, 1)

    expect(best?.hits.map(({ code, damage }) => `${code} ${damage}`)).toEqual(['nlight 20', 'dlight 12', 'nsig 20'])
    expect(best?.damage).toBe(52)

    if (!best) {
      throw new Error('there is a best string')
    }

    const clip = clipOfBest({ ...story, openings, kos: [] }, best)

    expect(clip).toMatchObject({ startMs: 1000, endMs: 2800, slots: [1, 2, 4], damage: 52 })
    expect([landedAt(clip, 1000), landedAt(clip, 1900), landedAt(clip, 2800)]).toEqual([1, 2, 3])
  })
})

describe('the stocks', () => {
  test('end in the KO that took them, with the string that did', () => {
    const ends = players.flatMap((player) => readStockEnds(player, story))
    const taken = ends.filter((end) => end.ko !== null)

    expect(taken).toHaveLength(story.kos.length)
    expect(taken.every((end) => end.hits.length > 0)).toBe(true)
  })

  test('name the one move when no opening is credited', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    expect(killingHitsOf({ ...ko, opening: null, code: 'sair', weapon: 'Sword' })).toMatchObject([
      { code: 'sair', weapon: 'Sword' },
    ])
  })

  test('say how the player held the stick on the hit that sent them out', () => {
    const [ko] = story.kos

    if (!ko) {
      throw new Error('the fixture has no KO')
    }

    const launch = { step: 101, victim: ko.victim, di: 'in' }

    const replayOf = (launches: unknown) =>
      ({ source: { startStep: 0, stepMs: 10, launches } }) as unknown as MatchReplay

    const own = { ...ko, flightFromMs: 1000 }

    expect(killDiOf(own, replayOf([{ ...launch, step: 50, di: 'out' }, launch]))).toBe('in')
    expect(killDiOf(own, replayOf([{ ...launch, victim: 99 }]))).toBeNull()
    expect(killDiOf(own, replayOf(null))).toBeNull()
  })
})

describe('kill range', () => {
  const rows = readRangeRows(players, story, [])
  const [opening] = story.openings

  if (!opening) {
    throw new Error('the fixture has no opening')
  }

  const blocksOf = (openings: StoryOpening[], teamHits: TeamHit[] = []) => {
    const own = players.map((player) => ({
      ...player,
      insight: { ...player.insight, stocks: player.insight.stocks.slice(0, 1) },
    }))

    const read = readRangeRows(own, { ...story, openings }, teamHits)

    return read
      .flatMap((row) => row.blocks)
      .map(({ attacker, from, to, look }) => ({ attacker, from: Math.round(from), to: Math.round(to), look }))
  }

  const strike = (attacker: number, startMs: number, hits: Array<[offsetMs: number, damage: number]>) => ({
    ...opening,
    attacker,
    target: 1,
    startMs,
    isKo: false,
    damageFrom: 0,
    hits: hits.map(([offsetMs, damage]) => ({ code: 'nair', weapon: 'Sword', damage, offsetMs, isTrue: false })),
  })

  test('marks an opening that began past it as lived, unless it took the stock', () => {
    const looks = [
      { ...strike(2, 100, [[0, 10]]), damageFrom: killDamage - 1 },
      { ...strike(2, 200, [[0, 10]]), damageFrom: killDamage },
      { ...strike(2, 300, [[0, 10]]), damageFrom: killDamage, isKo: true },
    ]

    expect(blocksOf(looks).map(({ look }) => look)).toEqual(['early', 'lived', 'took'])
  })

  test('stacks two openings at once hit by hit, with a teammate in between', () => {
    const openings = [
      strike(2, 100, [
        [0, 10],
        [300, 5],
      ]),
      strike(4, 200, [[0, 20]]),
    ]

    const teamHit: TeamHit = {
      timeMs: 600,
      lastMs: 600,
      attacker: 3,
      target: 1,
      code: 'dair',
      weapon: 'Axe',
      damage: 7,
      at: { x: 0, y: 0 },
    }

    expect(blocksOf(openings, [teamHit])).toEqual([
      { attacker: 2, from: 0, to: 10, look: 'early' },
      { attacker: 4, from: 10, to: 30, look: 'early' },
      { attacker: 2, from: 30, to: 35, look: 'early' },
      { attacker: 3, from: 35, to: 42, look: 'team' },
    ])
  })

  test('has room for the stock that lived the longest', () => {
    expect(rangeEndOf(rows)).toBeGreaterThan(Math.max(killDamage, ...rows.map((row) => row.endDamage)))
  })

  test('counts a chance as taken when it ended in the KO', () => {
    const count = chanceCountOf(readKillChances(story))

    expect(count.taken).toBeLessThanOrEqual(story.kos.length)
    expect(count.chances).toBeGreaterThanOrEqual(count.taken)
  })

  test('counts every other KO of an opening as one from under it', () => {
    for (const { slot } of players) {
      const own = story.kos.filter(({ killer, opening: from }) => killer === slot && from !== null)
      const chances = readKillChances(story).filter(({ opening: from }) => from.attacker === slot)

      expect(earlyKosOf(story, slot) + chanceCountOf(chances).taken).toBe(own.length)
    }
  })
})

describe('team damage', () => {
  test('marks the move that took the teammate out, and no other', () => {
    const [ko] = story.kos
    const [player] = players

    if (!ko || !player) {
      throw new Error('the fixture has no KO')
    }

    const at = { x: 0, y: 0 }
    const hit = { attacker: player.slot, target: 9, code: 'nair', weapon: 'Sword', damage: 9, at }

    const hits = [
      { ...hit, timeMs: 1000, lastMs: 1000 },
      { ...hit, timeMs: 5000, lastMs: 5400 },
    ]

    const taken = { ...ko, killer: player.slot, isByTeammate: true, flightFromMs: 5430 }
    const [own] = readTeamDamage([player], { ...story, kos: [taken] }, hits)

    expect(own?.moves.map((move) => move.ko)).toEqual([null, taken])
    expect(own?.kos).toEqual([taken])
    expect(own?.damage).toBe(player.insight.oddities.friendlyDamage)
  })
})

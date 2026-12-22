import { describe, expect, test } from 'bun:test'
import { clipOfString, kosOfString } from '../src/components/match/page/clips/clip'
import type { StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { bestStringOf } from '../src/components/match/page/stats/match-numbers'
import { readStrings } from '../src/components/match/page/strings/landed-strings'
import type { TopString } from '../src/components/match/page/strings/top-strings'
import { topStringsOf } from '../src/components/match/page/strings/top-strings'
import { readInsights } from './match-fixtures'

const story = { ...readMatchStory(readInsights('duel-a')), kos: [] }

function openingOf(index: number, codes: string[], damage: number): StoryOpening {
  const startMs = index * 10_000

  return {
    index,
    attacker: 1,
    target: 2,
    startMs,
    endMs: startMs + 1000,
    damage,
    cause: 'clean',
    startStep: 0,
    damageFrom: 0,
    hits: codes.map((code, place) => ({ code, weapon: 'Sword', damage: 0, offsetMs: place * 500, isTrue: false })),
  }
}

const openings = [
  openingOf(1, ['slight', 'sair'], 30),
  openingOf(2, ['slight', 'nsig'], 55),
  openingOf(3, ['slight', 'sair'], 20),
  openingOf(4, ['slight', 'rec'], 40),
  openingOf(5, ['slight', 'dair'], 10),
  openingOf(6, ['slight'], 90),
]

const shown = (strings: TopString[]) =>
  strings.map(({ hits, damage, times }) => [hits.map(({ code }) => code).join('>'), damage, times.length])

describe('the top strings', () => {
  test('count the same moves in the same order as one, with the most damage it did, and leave a lone hit out', () => {
    expect(shown(topStringsOf(readStrings({ ...story, openings }, 1), 9))).toEqual([
      ['slight>nsig', 55, 1],
      ['slight>rec', 40, 1],
      ['slight>sair', 30, 2],
      ['slight>dair', 10, 1],
    ])
  })

  test('are the hardest one and the ones that did the most over the match', () => {
    expect(shown(topStringsOf(readStrings({ ...story, openings }, 1), 2))).toEqual([
      ['slight>nsig', 55, 1],
      ['slight>sair', 30, 2],
    ])
  })

  test('begin with the time that did the most, so that is the clip they open on', () => {
    const later = [openingOf(1, ['slight', 'sair'], 20), openingOf(2, ['slight', 'sair'], 30)]
    const [string] = topStringsOf(readStrings({ ...story, openings: later }, 1), 4)

    expect(string?.times.map(({ damage }) => damage)).toEqual([30, 20])
  })

  test('are none without a string', () => {
    expect(topStringsOf([], 4)).toEqual([])
  })

  test.each(['duel-a', 'duel-b', 'doubles-a', 'doubles-b'] as const)(
    'of %s hold the best one in the numbers',
    (name) => {
      const own = readMatchStory(readInsights(name))

      for (const { slot } of own.players) {
        const best = bestStringOf(own, slot)
        const [first] = topStringsOf(readStrings(own, slot), 4)

        expect(first?.times ?? []).toEqual(best ? expect.arrayContaining([best]) : [])
        expect(first?.damage ?? 0).toBe(best?.damage ?? 0)
      }
    },
  )
})

test('a string plays on to the KO that came of it, also one on the second enemy', () => {
  const [first, second] = [openingOf(1, ['nlight', 'dsig'], 30), openingOf(1, ['dsig', 'nsig'], 50)]
  const onSecond = { ...second, index: 2, target: 4, startMs: first.startMs + 500, endMs: first.startMs + 1500 }
  const [real] = readMatchStory(readInsights('duel-a')).kos

  if (!real) {
    throw new Error('the fixture has no KO')
  }

  const ko = { ...real, victim: 4, timeMs: first.startMs + 4000, opening: onSecond, lastOpening: onSecond }
  const own = { ...story, openings: [first, onSecond], kos: [ko] }
  const [string] = readStrings(own, 1)

  if (!string) {
    throw new Error('there is a string')
  }

  expect(string.hits.map(({ code }) => code)).toEqual(['nlight', 'dsig', 'nsig'])
  expect(kosOfString(own, string)).toEqual([ko])
  expect(clipOfString(own, string)).toMatchObject({ ko, endMs: ko.timeMs, slots: [1, 2, 4], damage: 80 })
})

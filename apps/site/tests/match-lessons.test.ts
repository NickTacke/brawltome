import { describe, expect, test } from 'bun:test'
import type { MatchPlayer } from '../src/components/match/match-players'
import { matchPlayersOf } from '../src/components/match/match-players'
import type { MatchStory } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { killChancesOf } from '../src/components/match/page/player/kill-chances'
import { isTelling } from '../src/components/match/page/player/lead-words'
import { lessonName, readLessons } from '../src/components/match/page/player/lessons'
import { readLives } from '../src/components/match/page/player/lives'
import { momentsLostBy } from '../src/components/match/page/player/own-moments'
import { readReview } from '../src/components/match/page/review/review-stops'
import type { InsightsFixture } from './match-fixtures'
import { readInsights } from './match-fixtures'

type Seat = { story: MatchStory; picked: MatchPlayer }

function seatOf(name: InsightsFixture, slot: number): Seat {
  const insights = readInsights(name)
  const picked = matchPlayersOf(insights).find((player) => player.slot === slot)

  if (!picked) {
    throw new Error(`find player ${slot} in ${name}: not there`)
  }

  return { story: readMatchStory(insights), picked }
}

const fixtures: InsightsFixture[] = ['duel-a', 'duel-b', 'doubles-a', 'doubles-b']
const seats = fixtures.flatMap((name) => matchPlayersOf(readInsights(name)).map(({ slot }) => seatOf(name, slot)))
const lessonsAt = ({ story, picked }: Seat) => readLessons(story, picked.player)

// a timed match has points instead of stocks
function timed({ story, picked }: Seat): Seat {
  return { story: { ...story, players: story.players.map((player) => ({ ...player, score: 10 })) }, picked }
}

describe('what a match shows about a player', () => {
  test('names a move that kept getting punished, with every time it did', () => {
    const [first] = lessonsAt(seatOf('duel-a', 2))

    expect(first && lessonName(first)).toBe('dLight punished')
    expect(first).toMatchObject({ times: 4, detail: '77 damage taken' })
    expect(first?.moments.every(({ victim, lead }) => victim === 2 && lead?.action?.includes('down light'))).toBe(true)
  })

  test('says what the stocks lost early went at', () => {
    expect(lessonsAt(seatOf('doubles-b', 2))[0]).toMatchObject({
      title: 'Stocks lost early',
      detail: 'At 71 and 94 damage',
      practice: 'recover',
    })
  })

  test('ends with the enemy move that did the most, after the habits of the player', () => {
    const lessons = lessonsAt(seatOf('duel-b', 1))

    expect(lessons.map(lessonName)).toEqual(['Kill chances missed', 'Hit by sAir'])
  })

  test('is a few things at most, the costliest first, and nothing for a match without a habit', () => {
    for (const seat of seats) {
      const lessons = lessonsAt(seat)
      const costs = lessons.filter(({ key }) => key !== 'enemy-move').map(({ cost }) => cost)

      expect(lessons.length).toBeLessThanOrEqual(3)
      expect(costs).toEqual(costs.toSorted((left, right) => right - left))
    }

    expect(lessonsAt(seatOf('doubles-a', 1))).toEqual([])
  })

  test('counts no kill chance for a throw that does next to nothing', () => {
    const { all, missed } = killChancesOf(seatOf('duel-a', 1).story, 1)

    // three throws and a graze of the match were on an enemy in the red too
    expect(all.map(({ damage }) => Math.round(damage))).toEqual([10, 14, 16])
    expect(missed).toHaveLength(2)
  })

  test('counts no missed kill chances in a timed match', () => {
    const keys = lessonsAt(timed(seatOf('duel-b', 2))).map(({ key }) => key)

    expect(keys).not.toContain('kills')
  })
})

describe('the stocks of a player', () => {
  test('hold every opening an enemy won on them, each once and in the stock it happened in', () => {
    for (const { story, picked } of seats) {
      const lives = readLives(story, picked.slot)
      const held = lives.flatMap(({ lost }) => lost.map(({ key }) => key))

      expect(held).toEqual(momentsLostBy(story, picked.slot).map(({ key }) => key))
      expect(lives.map(({ number }) => number)).toEqual(lives.map((_, index) => index + 1))
    }
  })

  test('end in a KO, but for the one they still had', () => {
    const ends = readLives(seatOf('duel-a', 2).story, 2).map(({ end }) => end?.ko?.victim ?? null)

    expect(ends).toEqual([2, null])
  })
})

describe('the review of a player', () => {
  const namesOf = ({ story, picked }: Seat) => readReview(story, picked).map(({ name }) => name)

  test('goes through the habits and then the stocks, and every moment only once', () => {
    for (const { story, picked } of seats) {
      const stops = readReview(story, picked).flatMap((group) => group.stops)

      expect(new Set(stops).size).toBe(stops.length)
    }

    expect(namesOf(seatOf('duel-b', 1))).toEqual(['Kill chances missed', 'Stock 1', 'Stock 2', 'Stock 3'])
  })

  test('says how many of the times it shows', () => {
    const [kills] = readReview(seatOf('duel-b', 2).story, seatOf('duel-b', 2).picked)

    expect(kills).toMatchObject({ note: '5 of 8' })
    expect(kills?.stops).toHaveLength(5)
  })

  test('begins with the hardest hits when there is no habit', () => {
    expect(namesOf(seatOf('doubles-a', 1))[0]).toBe('Hardest hits')
  })

  test('calls the stocks of a timed match lives', () => {
    expect(namesOf(timed(seatOf('doubles-a', 1)))).toContain('Life 1')
  })

  test('leaves out where a player was hit when nothing else is known', () => {
    const lead = { kind: 'free' as const, action: null, beforeMs: null, wasInAir: true, attackBeforeMs: null }

    expect(isTelling(lead)).toBe(false)
    expect(isTelling({ ...lead, action: 'jumped' })).toBe(true)
    expect(isTelling({ ...lead, kind: 'landing' })).toBe(true)
    expect(isTelling(null)).toBe(false)
  })
})

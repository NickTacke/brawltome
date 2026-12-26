import { describe, expect, test } from 'bun:test'
import type { Lead, SummaryPlayer } from '@brawltome/contracts'
import { landedAt } from '../src/components/match/page/film/pace'
import type { MatchStory, StoryKo, StoryMoment, StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { leadWords } from '../src/components/match/page/player/lead-words'
import { clipOfMoment } from '../src/components/match/page/player/moment-clip'
import { momentsWonBy } from '../src/components/match/page/player/own-moments'
import { situationOf } from '../src/components/match/page/player/situation'
import { readUsedWeapons } from '../src/components/match/page/player/used-moves'
import { readWaysIn } from '../src/components/match/page/player/ways-in'
import type { InsightsFixture } from './match-fixtures'
import { readInsights } from './match-fixtures'

const fixtures: InsightsFixture[] = ['duel-a', 'duel-b', 'doubles-a', 'doubles-b']

function leadOf(kind: Lead['kind'], action: string | null = null, wasInAir = false): Lead {
  return { kind, action, beforeMs: 300, wasInAir, attackBeforeMs: null }
}

const weapons = [{ weapon: 'RocketLance', label: 'Rocket Lance', isWeapon: true, heldMs: 1, damage: 1 }]
const ann = { slot: 1, side: 1, weapons, dodges: 7, score: null } as unknown as SummaryPlayer
const bob = { slot: 2, side: 2, weapons: [], score: null } as unknown as SummaryPlayer

type Told = { attacker: number; damage: number; lead: Lead; damageFrom?: number; code?: string }

// a match of one opening after another, each a single hit
function storyOf(told: Told[], kos: StoryKo[] = []): MatchStory {
  const openings = told.map(({ attacker, damage, damageFrom = 0, code = 'nLight' }, index): StoryOpening => {
    const hits = [{ code, weapon: 'Sword', damage, offsetMs: 0, isTrue: false }]
    const startMs = 2000 + index * 1000

    return {
      index,
      attacker,
      target: attacker === 1 ? 2 : 1,
      startMs,
      endMs: startMs + 200,
      damage,
      damageFrom,
      hits,
    }
  })

  const moments = openings.map((opening, index): StoryMoment => {
    const { attacker, target, startMs, endMs, damage, hits } = opening
    const lead = told[index]?.lead ?? null

    return { index, key: `punish-${index}`, startMs, endMs, attacker, victim: target, damage, hits, ko: null, lead }
  })

  const falls = kos.map((ko, index): StoryMoment => {
    const fall = { index: 100 + index, key: `knockout-${ko.victim}-${ko.timeMs}`, startMs: ko.timeMs, endMs: ko.timeMs }

    return { ...fall, attacker: ko.killer, victim: ko.victim, damage: 0, hits: [], ko, lead: null }
  })

  return {
    durationMs: 60_000,
    players: [ann, bob],
    sides: [],
    openings,
    kos,
    stocks: [],
    moments: [...moments, ...falls],
  }
}

function koOf(victim: number, killer: number | null, damage: number, isByTeammate = false): StoryKo {
  const ko = { timeMs: 30_000, victim, killer, isByTeammate, damage, code: 'SD', weapon: null }

  return { ...ko, opening: null, lastOpening: null, flightFromMs: 29_000 }
}

describe('what a player was doing when hit', () => {
  test('is an attack of their own for a miss, a beaten swing and a trade', () => {
    expect((['whiff', 'swing', 'trade'] as const).map((kind) => situationOf(leadOf(kind)))).toEqual([
      'attacking',
      'attacking',
      'attacking',
    ])
  })

  test('is where they were when they did nothing', () => {
    expect(situationOf(leadOf('free', 'jumped', true))).toBe('air')
    expect(situationOf(leadOf('free'))).toBe('ground')
    expect(situationOf(leadOf('landing', null, true))).toBe('landing')
  })
})

describe('how a player got in', () => {
  test('is told by what the enemy was doing, the most frequent way first and its hardest time first', () => {
    const got = (damage: number, lead = leadOf('free')) => ({ attacker: 1, damage, lead })
    const story = storyOf([got(60, leadOf('whiff', 'Axe side light')), got(10), got(30), got(12)])
    const ways = readWaysIn(story, 1).map(({ title, moments }) => [title, moments.map(({ damage }) => damage)])

    expect(ways).toEqual([
      ['Caught on the ground', [30, 12, 10]],
      ['Punished their attack', [60]],
    ])
  })

  test('counts every opening of the match once', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const { slot } of story.players) {
        const keys = readWaysIn(story, slot).flatMap(({ moments }) => moments.map(({ key }) => key))
        const won = momentsWonBy(story, slot).map(({ key }) => key)

        expect(keys.toSorted()).toEqual(won.toSorted())
      }
    }
  })
})

describe('the moves a player pressed', () => {
  test('are listed by weapon with how often they landed, and the openings they were part of', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const player of story.players) {
        const weapons = readUsedWeapons(story, player)
        const damages = weapons.map(({ damage }) => damage)
        const moves = weapons.flatMap((weapon) => weapon.moves)

        expect(damages).toEqual(damages.toSorted((left, right) => right - left))
        expect(moves.length).toBeGreaterThan(0)
        expect(moves.every(({ uses, landed }) => uses > 0 && landed <= uses)).toBe(true)

        for (const { hit, moments, damage } of moves) {
          const isIn = ({ weapon }: { weapon: string }) => weapon === hit.weapon

          expect(moments.every(({ attacker, hits }) => attacker === player.slot && hits.some(isIn))).toBe(true)
          expect(damage > 0 && moments.length === 0).toBe(false)
        }
      }
    }
  })

  test('show the stocks they took first, then what they started', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const player of story.players) {
        const moves = readUsedWeapons(story, player).flatMap((weapon) => (weapon.isWeapon ? weapon.moves : []))

        for (const { hit, moments } of moves) {
          const isMove = (other: { code: string | null; weapon: string | null } | null | undefined) =>
            other?.code === hit.code && other.weapon === hit.weapon

          const ranks = moments.map(({ ko, hits }) => {
            if (isMove(ko)) {
              return 0
            }

            return isMove(hits[0]) ? 1 : 2
          })

          expect(ranks).toEqual(ranks.toSorted((left, right) => left - right))
        }
      }
    }
  })

  test('leave no opening out', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const player of story.players) {
        const weapons = readUsedWeapons(story, player)
        const played = new Set(weapons.flatMap(({ moves }) => moves.flatMap(({ moments }) => moments)))

        // a bot flies in on its own, nobody pressed it
        const won = momentsWonBy(story, player.slot).filter(({ hits }) =>
          hits.some(({ weapon }) => weapon !== 'SpawnBotFlyby'),
        )

        expect(won.filter((moment) => !played.has(moment)).map(({ key }) => key)).toEqual([])
      }
    }
  })
})

describe('the clip of a moment', () => {
  test('starts with what led to the hit, and its hits keep their time', () => {
    const story = storyOf([{ attacker: 2, damage: 20, lead: { ...leadOf('whiff'), beforeMs: 400 } }])
    const [moment] = story.moments
    const clip = moment ? clipOfMoment(story, moment) : null

    expect(clip).toMatchObject({ startMs: 1600, endMs: 2200, damage: 20 })
    expect(clip ? [landedAt(clip, 1900), landedAt(clip, 2000)] : []).toEqual([0, 1])
  })

  test('reaches back no further than a moment, and is the KO alone for a fall', () => {
    const story = storyOf(
      [{ attacker: 2, damage: 20, lead: { ...leadOf('dodge'), beforeMs: 9000 } }],
      [koOf(1, null, 56)],
    )

    const [hit, fall] = story.moments

    expect(hit ? clipOfMoment(story, hit)?.startMs : null).toBe(800)
    expect(fall ? clipOfMoment(story, fall) : null).toMatchObject({ startMs: 29_000, endMs: 30_000, slots: [1] })
  })
})

describe('what led to a hit, in words', () => {
  test('is said of the player who was hit', () => {
    expect(leadWords(leadOf('whiff', 'Rocket Lance side air'), 'own')).toBe('Whiffed sAir')
    expect(leadWords(leadOf('swing', 'Sword ground pound'), 'own')).toBe('GP got beaten')
    expect(leadWords(leadOf('free', 'jumped', true), 'own')).toBe('After a jump')
    expect(leadWords(leadOf('dodge', 'on the spot'), 'own')).toBe('Spot dodged')
    expect(leadWords(null, 'own')).toBe('')
  })

  test('is said of the enemy for a hit the player landed', () => {
    expect(leadWords(leadOf('whiff', 'Axe neutral air'), 'theirs')).toBe('Punished their nAir')
    expect(leadWords(leadOf('swing', 'Axe down light'), 'theirs')).toBe('Beat their dLight')
    expect(leadWords(leadOf('free'), 'theirs')).toBe('Clean hit')
  })
})

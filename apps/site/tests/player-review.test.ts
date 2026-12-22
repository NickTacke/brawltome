import { describe, expect, test } from 'bun:test'
import type { Lead, SummaryPlayer } from '@brawltome/contracts'
import { landedAt } from '../src/components/match/page/clips/clip'
import type { MatchStory, StoryKo, StoryMoment, StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readFixes } from '../src/components/match/page/player/fixes'
import { leadWords } from '../src/components/match/page/player/lead-words'
import { clipOfMoment } from '../src/components/match/page/player/moment-clip'
import { momentsLostBy } from '../src/components/match/page/player/own-moments'
import { situationOf } from '../src/components/match/page/player/situation'
import { perOpeningOf, readTools } from '../src/components/match/page/player/tools'
import type { InsightsFixture } from './match-fixtures'
import { readInsights } from './match-fixtures'

const fixtures: InsightsFixture[] = ['duel-a', 'duel-b', 'doubles-a', 'doubles-b']

function leadOf(kind: Lead['kind'], action: string | null = null, wasInAir = false): Lead {
  return { kind, action, beforeMs: 300, wasInAir, attackBeforeMs: null }
}

const weapons = [{ weapon: 'RocketLance', label: 'Rocket Lance', isWeapon: true, heldMs: 1, damage: 1 }]
const ann = { slot: 1, side: 1, weapons } as unknown as SummaryPlayer
const bob = { slot: 2, side: 2, weapons: [] } as unknown as SummaryPlayer

type Told = { attacker: number; damage: number; lead: Lead; damageFrom?: number; code?: string }

// a match of one opening after another, each a single hit
function storyOf(told: Told[], kos: StoryKo[] = []): MatchStory {
  const openings = told.map(({ attacker, damage, damageFrom = 0, code = 'nlight' }, index): StoryOpening => {
    const hits = [{ code, weapon: 'Sword', damage, offsetMs: 0, isTrue: false }]
    const startMs = 2000 + index * 1000

    return {
      index,
      attacker,
      target: attacker === 1 ? 2 : 1,
      startMs,
      endMs: startMs + 200,
      damage,
      cause: 'clean',
      startStep: index,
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
  const ko = { timeMs: 30_000, victim, killer, isByTeammate, damage, code: 'sd', weapon: null }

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

describe('what to fix', () => {
  test('is ranked by what it cost, each with every time it happened, the worst first', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const player of story.players) {
        const fixes = readFixes(story, player)
        const costs = fixes.map(({ cost }) => cost)

        expect(costs).toEqual(costs.toSorted((left, right) => right - left))

        for (const { count, moments, isDealt } of fixes) {
          const damages = moments.map(({ damage }) => damage)

          expect(moments).toHaveLength(count)
          expect(damages).toEqual(damages.toSorted((left, right) => right - left))
          expect(moments.every((moment) => (isDealt ? moment.attacker : moment.victim) === player.slot)).toBe(true)
        }
      }
    }
  })

  test('counts no opening twice, and none a teammate began', () => {
    const story = readMatchStory(readInsights('doubles-b'))

    for (const player of story.players) {
      const lost = momentsLostBy(story, player.slot)
      const taken = readFixes(story, player).filter(({ isDealt, koDamage }) => !isDealt && koDamage === null)
      const keys = taken.flatMap(({ moments }) => moments.map(({ key }) => key))

      expect(new Set(keys).size).toBe(keys.length)
      expect(keys.every((key) => lost.some((moment) => moment.key === key))).toBe(true)
    }
  })

  test('names the moves that were punished more than once, and leaves out what happened once', () => {
    const gp = leadOf('whiff', 'Rocket Lance ground pound', true)

    const story = storyOf([
      { attacker: 2, damage: 20, lead: gp },
      { attacker: 2, damage: 30, lead: leadOf('swing', 'Rocket Lance ground pound', true) },
      { attacker: 2, damage: 10, lead: leadOf('swing', 'Rocket Lance down air', true) },
      { attacker: 2, damage: 40, lead: leadOf('free', 'jumped', true) },
    ])

    const [fix, ...others] = readFixes(story, ann)

    expect(others).toEqual([])
    expect(fix).toMatchObject({ key: 'attacking', title: 'Hit while attacking', count: 3, cost: 60, note: '60 damage' })
    expect(fix?.moves).toEqual([{ hit: expect.objectContaining({ code: 'gp', weapon: 'RocketLance' }), count: 2 }])
    expect(fix?.moments.map(({ damage }) => damage)).toEqual([30, 20, 10])
  })

  test('says how many times in the air came after a jump', () => {
    const jumped = { attacker: 2, damage: 10, lead: leadOf('free', 'jumped', true) }
    const [fix] = readFixes(storyOf([jumped, jumped, { ...jumped, lead: leadOf('free', null, true) }]), ann)

    expect(fix).toMatchObject({ key: 'air', count: 3, note: '30 damage, 2 after a jump' })
  })

  test('puts a stock lost early by what was left in it, and leaves a teammate out of it', () => {
    const hit = { attacker: 2, damage: 40, lead: leadOf('landing') }
    const [first, second] = readFixes(storyOf([hit, hit], [koOf(1, null, 56)]), ann)

    expect(first).toMatchObject({ title: 'Fell out early', koDamage: 56, count: 1, cost: 165 - 56 })
    expect(first?.moments).toHaveLength(1)
    expect(second).toMatchObject({ key: 'landing', cost: 80 })
    expect(readFixes(storyOf([], [koOf(1, 2, 56)]), ann)[0]?.title).toBe('Stock lost early')
    expect(readFixes(storyOf([], [koOf(1, 2, 56, true)]), ann)).toEqual([])
    expect(readFixes(storyOf([], [koOf(1, 2, 120)]), ann)).toEqual([])
  })

  test('counts the openings on an enemy in the red that took no stock', () => {
    const chance = { attacker: 1, damage: 12, lead: leadOf('free'), damageFrom: 160 }
    const told = [chance, chance, chance, { ...chance, damageFrom: 149 }]
    const story = storyOf(told)
    const [last] = story.openings.slice(2, 3)
    const ko = { ...koOf(2, 1, 180), opening: last ?? null, lastOpening: last ?? null }

    expect(readFixes({ ...story, kos: [ko] }, ann)).toMatchObject([
      { key: 'kills', count: 2, cost: 24, isDealt: true, note: 'of 3 openings on an enemy in the red' },
    ])

    expect(readFixes(storyOf([chance]), ann)).toEqual([])
  })
})

describe('what worked', () => {
  test('is the moves that got in, the one that did so most often first', () => {
    const got = (code: string, damage: number) => ({ attacker: 1, damage, lead: leadOf('free'), code })
    const story = storyOf([got('slight', 10), got('dair', 30), got('slight', 12), got('dair', 5), got('rec', 50)])
    const tools = readTools(story, 1)

    expect(tools.map(({ opener, count, damage }) => [opener.code, count, damage])).toEqual([
      ['dair', 2, 35],
      ['slight', 2, 22],
    ])

    expect(tools[0]?.moments.map(({ damage }) => damage)).toEqual([30, 5])
  })

  test('keeps the moves that got in once when none got in twice', () => {
    const story = storyOf([
      { attacker: 1, damage: 10, lead: leadOf('free'), code: 'slight' },
      { attacker: 1, damage: 30, lead: leadOf('free'), code: 'dair' },
    ])

    expect(readTools(story, 1).map(({ opener }) => opener.code)).toEqual(['dair', 'slight'])
  })

  test('counts every opening of the match once, under the move that began it', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const { slot } of story.players) {
        for (const { opener, count, kos, moments } of readTools(story, slot)) {
          expect(moments).toHaveLength(count)
          expect(moments.every(({ attacker, hits }) => attacker === slot && hits[0]?.code === opener.code)).toBe(true)
          expect(kos).toBe(moments.filter(({ ko }) => ko !== null).length)
        }
      }
    }
  })

  test('compares what an opening gave both ways, and says nothing when a side had none', () => {
    const story = storyOf([
      { attacker: 1, damage: 10, lead: leadOf('free') },
      { attacker: 1, damage: 30, lead: leadOf('free') },
      { attacker: 2, damage: 15, lead: leadOf('free') },
    ])

    expect(perOpeningOf(story, 1)).toEqual({ own: 20, theirs: 15 })
    expect(perOpeningOf(storyOf([]), 1)).toBeNull()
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
    expect(leadWords(leadOf('whiff', 'Rocket Lance side air'), 'own')).toBe('Whiffed sair')
    expect(leadWords(leadOf('swing', 'Sword ground pound'), 'own')).toBe('gp got beaten')
    expect(leadWords(leadOf('free', 'jumped', true), 'own')).toBe('After a jump')
    expect(leadWords(leadOf('dodge', 'on the spot'), 'own')).toBe('Spot dodged')
    expect(leadWords(null, 'own')).toBe('')
  })

  test('is said of the enemy for a hit the player landed', () => {
    expect(leadWords(leadOf('whiff', 'Axe neutral air'), 'theirs')).toBe('Punished their nair')
    expect(leadWords(leadOf('swing', 'Axe down light'), 'theirs')).toBe('Beat their dlight')
    expect(leadWords(leadOf('free'), 'theirs')).toBe('Clean hit')
  })
})

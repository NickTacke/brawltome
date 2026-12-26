import { describe, expect, test } from 'bun:test'
import type { Lead, SummaryPlayer } from '@brawltome/contracts'
import { landedAt } from '../src/components/match/page/film/pace'
import type { MatchStory, StoryKo, StoryMoment, StoryOpening } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readFixes } from '../src/components/match/page/player/fixes'
import { leadWords } from '../src/components/match/page/player/lead-words'
import { captionOf } from '../src/components/match/page/player/moment-caption'
import { clipOfMoment } from '../src/components/match/page/player/moment-clip'
import { momentsLostBy, momentsWonBy } from '../src/components/match/page/player/own-moments'
import { situationOf } from '../src/components/match/page/player/situation'
import { readUsedWeapons } from '../src/components/match/page/player/used-moves'
import { readWins } from '../src/components/match/page/player/wins'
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

describe('what to fix', () => {
  test('is ranked by what it cost, each with every time it happened, the worst first', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const player of story.players) {
        const fixes = readFixes(story, player)
        const costs = fixes.map(({ damage }) => damage)

        expect(costs).toEqual(costs.toSorted((left, right) => right - left))

        for (const { count, moments, caption } of fixes) {
          const damages = moments.map(({ damage }) => damage)
          const isDealt = caption === 'enemy-damage'

          expect(moments).toHaveLength(count)
          expect(damages).toEqual(damages.toSorted((left, right) => right - left))
          expect(moments.every((moment) => (isDealt ? moment.attacker : moment.victim) === player.slot)).toBe(true)
        }
      }
    }
  })

  test('counts every opening an enemy won once, and none a teammate began', () => {
    const story = readMatchStory(readInsights('doubles-b'))

    for (const player of story.players) {
      const lost = momentsLostBy(story, player.slot)
      const taken = readFixes(story, player).filter(({ key }) => key.startsWith('lost-'))
      const keys = taken.flatMap(({ moments }) => moments.map(({ key }) => key))

      expect(keys.toSorted()).toEqual(lost.map(({ key }) => key).toSorted())
    }
  })

  test('names the moves that were punished more than once, and lists what happened once too', () => {
    const gp = leadOf('whiff', 'Rocket Lance ground pound', true)

    const story = storyOf([
      { attacker: 2, damage: 20, lead: gp },
      { attacker: 2, damage: 30, lead: leadOf('swing', 'Rocket Lance ground pound', true) },
      { attacker: 2, damage: 10, lead: leadOf('swing', 'Rocket Lance down air', true) },
      { attacker: 2, damage: 40, lead: leadOf('free', 'jumped', true) },
    ])

    const [fix, ...others] = readFixes(story, ann)

    expect(others).toMatchObject([{ key: 'lost-air', count: 1, damage: 40, note: null }])
    expect(fix).toMatchObject({ key: 'lost-attacking', title: 'Hit while attacking', count: 3, damage: 60 })
    expect(fix?.moves).toEqual([{ hit: expect.objectContaining({ code: 'GP', weapon: 'RocketLance' }), count: 2 }])
    expect(fix?.moments.map(({ damage }) => damage)).toEqual([30, 20, 10])
  })

  test('says how many times in the air came after a jump', () => {
    const jumped = { attacker: 2, damage: 10, lead: leadOf('free', 'jumped', true) }
    const [fix] = readFixes(storyOf([jumped, jumped, { ...jumped, lead: leadOf('free', null, true) }]), ann)

    expect(fix).toMatchObject({ key: 'lost-air', count: 3, damage: 30, note: '2 after a jump' })
  })

  test('says how often a player dodged beside the dodges that were read', () => {
    const [fix] = readFixes(storyOf([{ attacker: 2, damage: 10, lead: leadOf('dodge', 'left') }]), ann)

    expect(fix).toMatchObject({ key: 'lost-dodging', title: 'Dodge read', note: 'of 7 dodges' })
  })

  test('puts a stock lost early by what was left in it, and leaves a teammate out of it', () => {
    const hit = { attacker: 2, damage: 40, lead: leadOf('landing') }
    const [first, second] = readFixes(storyOf([hit, hit], [koOf(1, null, 56)]), ann)

    expect(first).toMatchObject({ title: 'Fell out early', koDamage: 56, count: 1, damage: 165 - 56 })
    expect(first?.moments).toHaveLength(1)
    expect(second).toMatchObject({ key: 'lost-landing', damage: 80 })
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
      { key: 'kills', count: 2, damage: 24, caption: 'enemy-damage', note: 'of 3 openings on an enemy in the red' },
    ])

    expect(readFixes(storyOf([chance]), ann)).toEqual([])
  })
})

describe('what worked', () => {
  test('is how the player got in by what the enemy was doing, with the moves that did it', () => {
    const got = (code: string, damage: number, lead = leadOf('free')) => ({ attacker: 1, damage, lead, code })

    const story = storyOf([
      got('sLight', 10),
      got('dAir', 30),
      got('sLight', 12),
      got('rec', 60, leadOf('whiff', 'Axe side light')),
    ])

    const [first, second, ...others] = readWins(story, 1)

    expect(others).toEqual([])
    expect(first).toMatchObject({ key: 'won-attacking', title: 'Punished their attack', count: 1, damage: 60 })
    expect(second).toMatchObject({ key: 'won-ground', title: 'Caught on the ground', count: 3, damage: 52 })

    expect(second?.moves.map(({ hit, count }) => [hit.code, count])).toEqual([
      ['sLight', 2],
      ['dAir', 1],
    ])

    expect(second?.moments.map(({ damage }) => damage)).toEqual([30, 12, 10])
  })

  test('lists the stocks taken last, beside the chances there were', () => {
    const chance = { attacker: 1, damage: 12, lead: leadOf('free'), damageFrom: 160 }
    const story = storyOf([chance, chance])
    const [taken] = story.moments
    const ko = koOf(2, 1, 180)
    const moments = story.moments.map((moment) => (moment === taken ? { ...moment, ko } : moment))

    expect(readWins({ ...story, moments, kos: [ko] }, 1).at(-1)).toMatchObject({
      key: 'kos',
      title: 'Stock taken',
      count: 1,
      note: '2 openings on an enemy in the red',
      caption: 'theirs',
    })

    expect(readWins({ ...storyOf([chance]), moments: moments.slice(0, 1) }, 1).at(-1)?.note).toBe(
      '1 opening on an enemy in the red',
    )

    expect(readWins(story, 1).map(({ key }) => key)).toEqual(['won-ground'])
  })

  test('says of the stocks taken that their openings are listed above too', () => {
    const story = readMatchStory(readInsights('duel-a'))

    for (const { slot } of story.players) {
      for (const { key, isCountedElsewhere } of readWins(story, slot)) {
        expect(isCountedElsewhere).toBe(key === 'kos')
      }
    }
  })

  test('calls them KOs in a timed match, which has no stocks', () => {
    const story = readMatchStory(readInsights('doubles-b'))
    const [player] = story.players.filter(({ kos }) => kos > 1)
    const timed = { ...story, players: story.players.map((other) => ({ ...other, score: 10 })) }

    expect(readWins(story, player?.slot ?? 0).at(-1)?.title).toBe('Stocks taken')
    expect(readWins(timed, player?.slot ?? 0).at(-1)?.title).toBe('KOs')
  })

  test('counts every stock the player took, as the match does', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const { slot, kos } of story.players) {
        const taken = readWins(story, slot).find(({ key }) => key === 'kos')

        expect(taken?.count ?? 0).toBe(kos)
        expect(taken?.moments ?? []).toHaveLength(kos)
      }
    }
  })

  test('counts every opening of the match once, under what the enemy was doing', () => {
    for (const name of fixtures) {
      const story = readMatchStory(readInsights(name))

      for (const { slot } of story.players) {
        const ways = readWins(story, slot).filter(({ key }) => key.startsWith('won-'))
        const keys = ways.flatMap(({ moments }) => moments.map(({ key }) => key))

        expect(keys.toSorted()).toEqual(
          momentsWonBy(story, slot)
            .map(({ key }) => key)
            .toSorted(),
        )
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

  test('is the damage of the player who was hit for a kill chance', () => {
    const story = storyOf([{ attacker: 1, damage: 12, lead: leadOf('free'), damageFrom: 160 }])
    const [chance] = story.moments

    expect(chance && captionOf('enemy-damage', story, chance)).toBe('Enemy at 160')
  })
})

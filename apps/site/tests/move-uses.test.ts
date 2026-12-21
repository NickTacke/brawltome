import { describe, expect, test } from 'bun:test'
import type { ReplayCast, ReplayTimelineInput } from '@brawltome/replay-core'
import { matchPlayersOf } from '../src/components/match/match-players'
import { clipOfSwing } from '../src/components/match/page/clips/clip'
import type { MatchStory } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import type { Swings } from '../src/components/match/page/replay/swings'
import { readSwings } from '../src/components/match/page/replay/swings'
import { itemDamageOf, readUsedWeapons } from '../src/components/match/page/stats/move-uses'
import { readInsights, readTeamKoMatch } from './match-fixtures'

const story: MatchStory = { ...readMatchStory(readInsights('duel-a')), openings: [], kos: [] }

const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
  { slot: 3, side: 2 },
]

// the game marks the casts a button started
const pressedFlag = 0x80_0000

function castOf(step: number, player: number, move: string, flags = pressedFlag): ReplayCast {
  return { step, player, move, powerId: 0, flags, exhausted: false, parent: null }
}

function hitOf(step: number, move: string, damage: number, weapon = 'Sword', target = 2) {
  return { step, type: 'hit', attacker: 1, target, move, weapon, damage }
}

const koOf = (step: number, player: number, killer: number) => ({ step, type: 'ko', player, killer })

const timeline: ReplayTimelineInput = {
  stepMs: 10,
  startStep: 0,
  endStep: 1000,
  casts: [
    castOf(100, 1, 'SwordAirSide'),
    castOf(200, 1, 'SwordAirSide'),
    castOf(300, 1, 'SwordDown'),
    castOf(600, 1, 'SpearSide'),
    castOf(650, 2, 'SpearSide'),
  ],
  events: [hitOf(110, 'SwordAirSide', 12), hitOf(310, 'SwordDown', 8), hitOf(312, 'SwordDown', 6)],
  positions: { every: 1, slots: [] },
  animations: [],
  state: [
    {
      slot: 1,
      animation: [],
      weapon: [
        [0, 'Sword'],
        [500, 'Spear'],
      ],
    },
    { slot: 2, animation: [], weapon: [[0, 'Spear']] },
  ],
}

type LooseEvent = { step: number; type: string }

const withEvents = (...events: LooseEvent[]) => ({ ...timeline, events: [...(timeline.events ?? []), ...events] })

function swingsOf(source: ReplayTimelineInput, roster = players): Swings {
  const swings = readSwings(source, roster)

  if (!swings) {
    throw new Error('expected casts')
  }

  return swings
}

describe('the moves used', () => {
  test('are every press by the weapon in hand, the one with the most damage first', () => {
    const [sword, spear] = readUsedWeapons(swingsOf(timeline), story, 1)

    expect(sword?.moves.map(({ code, landed, uses, damage }) => [code, landed, uses.length, damage])).toEqual([
      ['dlight', 1, 1, 14],
      ['sair', 1, 2, 12],
    ])

    expect(spear?.moves.map(({ code, landed }) => [code, landed])).toEqual([['slight', 0]])
  })

  test('mark the press that took a stock, on whichever enemy it hit', () => {
    const second = hitOf(312, 'SwordDown', 6, 'Sword', 3)

    const usesWhenOut = (...kos: LooseEvent[]) =>
      readUsedWeapons(swingsOf(withEvents(second, ...kos)), story, 1)
        .flatMap((weapon) => weapon.moves)
        .flatMap(({ code, uses }) => uses.flatMap((use) => (use.victims.length === 0 ? [] : [[code, ...use.victims]])))

    expect(usesWhenOut(koOf(360, 2, 1))).toEqual([['dlight', 2]])
    expect(usesWhenOut(koOf(360, 3, 1))).toEqual([['dlight', 3]])
    expect(usesWhenOut(koOf(360, 3, 2))).toEqual([])
    // both stocks, the last one out last
    expect(usesWhenOut(koOf(360, 3, 1), koOf(370, 2, 1))).toEqual([['dlight', 3, 2]])
  })

  test('are told apart from what an attack sets off, and name the attack that joins the chakrams', () => {
    const casts = [
      castOf(100, 1, 'GreatswordAirDown'),
      castOf(106, 1, 'GreatswordAirDStanceClose', 0),
      castOf(600, 1, 'ChakramModeSwapSide'),
    ]

    const weapon: Array<[number, string]> = [
      [0, 'Greatsword'],
      [500, 'Chakram'],
    ]

    const events = [
      hitOf(110, 'GreatswordAirDStanceClose', 20, 'Greatsword'),
      hitOf(610, 'ChakramModeSwapSide', 11, 'Chakram'),
    ]

    const used = readUsedWeapons(
      swingsOf({ ...timeline, casts, events, state: [{ slot: 1, animation: [], weapon }] }),
      story,
      1,
    )

    expect(used.map(({ weapon: name, damage }) => [name, damage])).toEqual([
      ['Greatsword', 20],
      ['Chakram', 11],
    ])

    expect(used.map(({ moves }) => moves.map(({ code, uses }) => [code, uses.length]))).toEqual([
      [['dair', 1]],
      [['slight', 1]],
    ])
  })
})

test('what items did is counted beside the weapons, thrown or flying by', () => {
  const casts = [...(timeline.casts ?? []), castOf(700, 1, 'ChargeThrow', 0)]

  const events = [
    { step: 710, type: 'throw', player: 1, weapon: 'SpikeBall' },
    hitOf(740, 'SpikeBallThrown', 18, 'SpikeBall'),
    hitOf(800, 'SpawnBotFlyby', 15, 'SpawnBotFlyby'),
  ]

  const weapons = new Set(['Sword', 'Spear'])

  expect(itemDamageOf(swingsOf({ ...withEvents(...events), casts }), 1, weapons)).toBe(33)
  expect(itemDamageOf(swingsOf(timeline), 1, weapons)).toBe(0)
})

describe('the weapons of a real 2v2', () => {
  const { insights, timeline: real } = readTeamKoMatch()
  const realStory = readMatchStory(insights)
  const swings = swingsOf(real, realStory.players)

  test.each([1, 2, 3, 4])('add up to what the insights say of player %d', (slot) => {
    const used = readUsedWeapons(swings, realStory, slot)
    const known = matchPlayersOf(insights).find((entry) => entry.slot === slot)?.player.weapons ?? []
    const uses = used.flatMap(({ moves }) => moves.flatMap((move) => move.uses))
    const kos = realStory.kos.filter((ko) => ko.killer === slot && !ko.isByTeammate)
    const openings = realStory.openings.filter((opening) => opening.attacker === slot)

    expect(openings.length).toBeGreaterThan(0)
    expect(used.reduce((total, weapon) => total + weapon.openings, 0)).toBe(openings.length)
    expect(uses.flatMap((use) => use.victims)).toHaveLength(kos.length)

    for (const { weapon, damage } of known) {
      const moves = used.find((entry) => entry.weapon === weapon)?.moves ?? []

      expect(Math.abs(moves.reduce((total, move) => total + move.damage, 0) - damage)).toBeLessThan(0.5)
    }
  })

  test('play each hit from its place in its opening', () => {
    for (const { weapon, moves } of readUsedWeapons(swings, realStory, 2)) {
      for (const { code, uses } of moves) {
        for (const use of uses.filter(({ targets }) => targets.length > 0)) {
          const clip = clipOfSwing(realStory, { ...use, attacker: 2, code, weapon })

          expect(clip.hits[0]).toMatchObject({ code, offsetMs: 0 })
        }
      }
    }
  })
})

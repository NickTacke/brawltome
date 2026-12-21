import { describe, expect, test } from 'bun:test'
import type { ReplayCast, ReplayTimelineInput } from '@brawltome/replay-core'
import type { MatchStory } from '../src/components/match/page/match-story'
import { readMatchStory } from '../src/components/match/page/match-story'
import type { Swings } from '../src/components/match/page/replay/swings'
import { readSwings } from '../src/components/match/page/replay/swings'
import { readUsedWeapons } from '../src/components/match/page/stats/move-uses'
import { readInsights } from './match-fixtures'

const story: MatchStory = { ...readMatchStory(readInsights('duel-a')), openings: [], kos: [] }

const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
]

function castOf(step: number, player: number, move: string): ReplayCast {
  return { step, player, move, powerId: 0, flags: 0, exhausted: false, parent: null }
}

function hitOf(step: number, move: string, damage: number) {
  return { step, type: 'hit', attacker: 1, target: 2, move, weapon: 'Sword', damage }
}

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

function swingsOf(source: ReplayTimelineInput): Swings {
  const swings = readSwings(source, players)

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

  test('mark the press that took a stock', () => {
    const ko: MatchStory['kos'][number] = {
      timeMs: 3600,
      victim: 2,
      killer: 1,
      isByTeammate: false,
      damage: 180,
      code: 'dlight',
      weapon: 'Sword',
      opening: null,
      flightFromMs: 3120,
    }

    const moves = readUsedWeapons(swingsOf(timeline), { ...story, kos: [ko] }, 1).flatMap((weapon) => weapon.moves)
    const killing = moves.filter((move) => move.uses.some((use) => use.isKo))

    expect(killing.map((move) => move.code)).toEqual(['dlight'])
  })
})

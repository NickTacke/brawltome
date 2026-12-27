import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { timelineFromReplay } from '@brawltome/replay-core'
import { matchPlayersOf } from '../src/components/match/match-players'
import { readMatchStory } from '../src/components/match/page/match-story'
import { fastFallStepsOf } from '../src/components/match/page/movement/fast-falls'
import type { PlayerMovement } from '../src/components/match/page/movement/movement'
import {
  amountOf,
  amountSaid,
  isEvenPlay,
  perMinute,
  readMovement,
} from '../src/components/match/page/movement/movement'
import { readMatchReplay } from '../src/components/match/page/replay/match-replay'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'
import { readTeamKoMatch } from './match-fixtures'

const { insights, timeline: fixture } = readTeamKoMatch()
const story = readMatchStory(insights, readTeamHits(fixture))
const players = matchPlayersOf(insights)
const [first, second] = fixture.state

if (!first || !second) {
  throw new Error('the fixture has players')
}

type Fall = {
  fastFall: Array<[number, boolean]>
  inAir: Array<[number, boolean]>
  speedChanges: number[]
  status?: Array<[number, string]>
}

const liveAllAlong: Fall['status'] = [[0, 'live']]

// a match in which the first player falls like this. the speed is down, in hundredths, as the timeline has it
function sourceWith({ fastFall, inAir, speedChanges, status = liveAllAlong }: Fall): ReplayTimelineInput {
  const still = speedChanges.map(() => 0)
  const motion = [{ slot: first.slot, from: 0, x: still, y: still, vx: still, vy: speedChanges, fastFall }]

  return { ...fixture, motion, state: [{ ...first, inAir, status }, second] }
}

function fallsOf(fall: Fall): number[] | null {
  const source = sourceWith(fall)

  return fastFallStepsOf(source, timelineFromReplay(source), first.slot)
}

const falling = Array.from({ length: 60 }, () => 100)
const inAirAllAlong: Fall['inAir'] = [[0, true]]

const twoStretches: Fall['fastFall'] = [
  [0, false],
  [10, true],
  [20, false],
  [26, true],
  [40, false],
]

describe('the fast falls of a player', () => {
  test('are one for every stretch the game asked for it', () => {
    const landedBetween: Fall['inAir'] = [
      [0, true],
      [22, false],
      [24, true],
    ]

    expect(fallsOf({ fastFall: twoStretches, inAir: landedBetween, speedChanges: falling })).toEqual([10, 26])
  })

  test('are one when the fall went on between two stretches', () => {
    expect(fallsOf({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: falling })).toEqual([10])
  })

  test('are two when they went up again between two stretches', () => {
    // a jump at step 22 turns the speed upward
    const jumped = falling.map((change, step) => (step === 22 ? -3000 : change))

    expect(fallsOf({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: jumped })).toEqual([10, 26])
  })

  test('are two when a dodge held them still between two stretches', () => {
    // all the speed of 23 steps is gone at step 22, and there is none until step 25
    const held = falling.map((change, step) => (step === 22 ? -2200 : step === 23 || step === 24 ? 0 : change))

    expect(fallsOf({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: held })).toEqual([10, 26])
  })

  test('are two when they lost the stock between two stretches', () => {
    const status: Fall['status'] = [
      [0, 'live'],
      [21, 'ko'],
      [24, 'live'],
    ]

    expect(fallsOf({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: falling, status })).toEqual([10, 26])
  })

  test('are unknown for a player the timeline has no motion of', () => {
    const source = sourceWith({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: falling })

    expect(fastFallStepsOf(source, timelineFromReplay(source), second.slot)).toBeNull()
  })

  test('are unknown in a match whose timeline has no motion', () => {
    const source = { ...fixture, motion: null }

    expect(fastFallStepsOf(source, timelineFromReplay(source), first.slot)).toBeNull()
  })
})

describe('how everybody moved', () => {
  const movement = readMovement(story, players, null)

  test('is read for every player from what the match counted', () => {
    expect(movement.map(({ player }) => player.slot)).toEqual(players.map(({ slot }) => slot))

    for (const { player, counts } of movement) {
      expect(counts).toMatchObject({
        jumps: player.extras.jumps,
        dashes: player.extras.dashes,
        dashJumps: player.extras.dashJumps,
        dodges: player.player.dodges,
        gravityCancels: player.insight.oddities.gravityCancels,
      })
    }
  })

  test('has no fast falls without the timeline, and says so with a dash', () => {
    const [own] = movement

    expect(own?.counts.fastFalls).toBeNull()
    expect(amountSaid(own ? amountOf(own, 'fastFalls', 'total') : 0, 'total')).toBe('–')
  })

  test('counts the fast falls of the timeline once it is there', () => {
    const source = sourceWith({ fastFall: twoStretches, inAir: inAirAllAlong, speedChanges: falling })
    const timeline = timelineFromReplay(source)
    const replay = readMatchReplay({ insights, story, teamHits: [], source, timeline })
    const counted = readMovement(story, players, replay)

    expect(counted.find(({ player }) => player.slot === first.slot)?.counts.fastFalls).toBe(1)
  })

  test('takes the time of their lives as the time they had to move', () => {
    const inMatch = movement.map(({ player, playMs }) => [player.slot, playMs])

    // the fourth was out a good while before the match was over
    expect(inMatch).toEqual([
      [1, 102_576],
      [2, 106_016],
      [3, 101_280],
      [4, 68_096],
    ])
  })
})

const [someone, another] = players

if (!someone || !another) {
  throw new Error('the fixture has players')
}

const none = { jumps: 0, dashes: 0, dashJumps: 0, fastFalls: 0, dodges: 0, gravityCancels: 0 }

const made = (player: typeof someone, playMs: number, counts: Partial<PlayerMovement['counts']>): PlayerMovement => ({
  player,
  playMs,
  counts: { ...none, ...counts },
})

describe('the number a way of moving is shown as', () => {
  const own = made(someone, 120_000, { jumps: 90, gravityCancels: 1, dashes: 0 })

  test('is the count, or how often in a minute of their own time', () => {
    expect(amountOf(own, 'jumps', 'total')).toBe(90)
    expect(amountOf(own, 'jumps', 'rate')).toBe(45)
    expect(perMinute(5, 0)).toBe(0)
  })

  test('keeps a decimal for a rate under ten, but not for none', () => {
    expect(amountSaid(45, 'rate')).toBe('45')
    expect(amountSaid(amountOf(own, 'gravityCancels', 'rate'), 'rate')).toBe('0.5')
    expect(amountSaid(amountOf(own, 'dashes', 'rate'), 'rate')).toBe('0')
    expect(amountSaid(1, 'total')).toBe('1')
  })

  test('is ten and not 10.0 for a rate just under it', () => {
    expect(amountSaid(9.96, 'rate')).toBe('10')
    expect(amountSaid(9.94, 'rate')).toBe('9.9')
  })
})

describe('whether counts can be compared as they are', () => {
  test('they can when everybody was in the match about as long', () => {
    expect(isEvenPlay([made(someone, 100_000, {}), made(another, 90_000, {})])).toBe(true)
  })

  test('they can not when somebody was out early', () => {
    expect(isEvenPlay([made(someone, 100_000, {}), made(another, 60_000, {})])).toBe(false)
  })
})

import { describe, expect, test } from 'bun:test'
import { prepareMatch, withPlayers } from '@brawltome/match-drawing'
import { viewerTimeline } from '@brawltome/match-drawing/testing'
import type { ReplayCast, ReplayEvent } from '@brawltome/replay-core'
import { hudRowsAt } from '../src/hud'
import { pointsAt } from '../src/points'

const hit = (step: number, damage: number, more: Partial<ReplayEvent> = {}): ReplayEvent => ({
  step,
  type: 'hit',
  attacker: 1,
  target: 2,
  move: 'SwordSide',
  damage,
  teamDamage: false,
  ...more,
})

type Played = { events: ReplayEvent[]; score?: number | null; otherScore?: number; casts?: ReplayCast[] }

// player 1 attacks from 100 to 140. the match ends at 625
function timedMatch({ events, score = 10, otherScore, casts = [] }: Played) {
  const timeline = viewerTimeline()

  const state = timeline.state.map((player) => ({
    ...player,
    stocks: [],
    move: [
      [0, ''],
      [100, 'SwordSide'],
      [140, ''],
    ] as Array<[number, string]>,
  }))

  return withPlayers(prepareMatch({ ...timeline, state, events, casts }), [
    { slot: 1, score },
    { slot: 2, score: otherScore },
  ])
}

describe('the points of a timed match', () => {
  test('come in for the damage of a whole attack once it is over, a point for every ten', () => {
    const match = timedMatch({ events: [hit(105, 14), hit(120, 12)], score: 3 })

    expect([0, 120, 139, 140, 300].map((step) => pointsAt(match, 1, step))).toEqual([0, 0, 0, 3, 3])
  })

  test('come in at once for something that lands after the attack', () => {
    const match = timedMatch({ events: [hit(200, 18)], score: 2 })

    expect(pointsAt(match, 1, 199)).toBe(0)
    expect(pointsAt(match, 1, 200)).toBe(2)
  })

  test('are five for a KO, and none for one’s own fall or for what is done to a teammate or oneself', () => {
    const events: ReplayEvent[] = [
      { step: 200, type: 'ko', player: 2, killer: 1 },
      { step: 210, type: 'ko', player: 1, killer: null },
      { step: 215, type: 'ko', player: 2, killer: 1, teamKo: true },
      hit(220, 30, { teamDamage: true }),
      hit(230, 30, { target: 1 }),
    ]

    expect(pointsAt(timedMatch({ events, score: 5 }), 1, 300)).toBe(5)
  })

  test('are shared out among the others when the player in front falls out alone', () => {
    const fall = (step: number, player: number) => ({ step, type: 'ko', player, killer: null })
    const match = timedMatch({ events: [hit(200, 20), fall(300, 2), fall(400, 1)], score: 2, otherScore: 5 })

    expect([299, 399].map((step) => pointsAt(match, 1, step))).toEqual([2, 2])
    expect([399, 400].map((step) => pointsAt(match, 2, step))).toEqual([0, 5])
  })

  test('are one for passing a bomb and one for calling a sidekick', () => {
    const cast = { step: 210, player: 1, move: 'SpawnBotHorn', powerId: 1, flags: 0, exhausted: false, parent: null }
    const events = [hit(200, 1, { move: 'StickyBombPassPower' })]

    expect(pointsAt(timedMatch({ events, casts: [cast], score: 2 }), 1, 205)).toBe(1)
    expect(pointsAt(timedMatch({ events, casts: [cast], score: 2 }), 1, 210)).toBe(2)
  })

  test('end on the game’s number, with what was counted stretched to it', () => {
    const events = [hit(200, 20), hit(300, 20)]

    const pointsOf = (score: number) => {
      const match = timedMatch({ events, score })

      return [199, 200, 300, 625].map((step) => pointsAt(match, 1, step))
    }

    expect(pointsOf(4)).toEqual([0, 2, 4, 4])
    expect(pointsOf(3)).toEqual([0, 2, 3, 3])
    expect(pointsOf(6)).toEqual([0, 3, 6, 6])
  })

  test('stay at none until the end when none were counted', () => {
    const match = timedMatch({ events: [], score: 2 })

    expect([300, 625].map((step) => pointsAt(match, 1, step))).toEqual([0, 2])
  })

  test('are only there at the end of a match that went by other rules', () => {
    const match = timedMatch({ events: [hit(200, 200)], score: 2 })

    expect(pointsAt(match, 1, 300)).toBeUndefined()
    expect(pointsAt(match, 1, 625)).toBe(2)
    expect(pointsAt(timedMatch({ events: [], score: -2 }), 1, 300)).toBeUndefined()
  })

  test('stand in the corner of a match without stocks, also when there are none yet', () => {
    const corner = (match: ReturnType<typeof timedMatch>) =>
      hudRowsAt(match, [], 300)
        .flat()
        .map(({ points }) => points)

    expect(corner(timedMatch({ events: [hit(200, 40)], score: 4 }))).toEqual([4, undefined])
    expect(corner(timedMatch({ events: [], score: 0 }))).toEqual([0, undefined])
    expect(corner(timedMatch({ events: [], score: null }))).toEqual([undefined, undefined])
  })
})

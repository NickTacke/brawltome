import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { timelineFromReplay } from '@brawltome/replay-core'
import { readSwings } from '../src/components/match/page/replay/swings'
import type { DroppedFollowUp } from '../src/components/match/page/strings/dropped-follow-ups'
import { mostDroppedOf, readDroppedFollowUps } from '../src/components/match/page/strings/dropped-follow-ups'

type Swing = { player: number; step: number; move: string; lengthSteps?: number; hitboxAfterSteps?: number }
type Hit = { step: number; attacker: number; target: number; move: string; stunSteps: number; weapon?: string }
type Ko = { step: number; player: number; killer: number }
type Extra = { targetX?: number; kos?: Ko[] }

const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
  { slot: 3, side: 2 },
]

// the game marks the casts a button started
const pressedFlag = 0x80_0000

const steps = 701
const still = Array.from({ length: steps }, () => 0)

function standingAt(slot: number, x: number) {
  const rest = still.slice(1)

  return { slot, from: 0, x: [x * 10, ...rest], y: still, lineX: still, lineY: still, radius: [300, ...rest] }
}

// swings and the hits they landed. everyone stands at x 0 unless targetX moves the second
function timelineOf(swings: Swing[], hits: Hit[], { targetX = 0, kos = [] }: Extra): ReplayTimelineInput {
  return {
    stepMs: 16,
    startStep: 0,
    endStep: steps,
    events: [
      ...hits.map((hit) => ({ weapon: 'Sword', ...hit, type: 'hit', damage: 10, x: 0, y: 0 })),
      ...kos.map((ko) => ({ ...ko, type: 'ko' })),
    ],
    positions: { every: 1, slots: [] },
    state: players.map(({ slot }) => ({
      slot,
      animation: [],
      weapon: [[0, 'Sword']],
      hitstun: hits
        .filter((hit) => hit.target === slot)
        .flatMap(
          ({ step, stunSteps }): Array<[number, boolean]> => [
            [step, true],
            [step + stunSteps, false],
          ],
        ),
      move: swings
        .filter((swing) => swing.player === slot)
        .flatMap(
          ({ step, move, lengthSteps = 20 }): Array<[number, string]> => [
            [step, move],
            [step + lengthSteps, ''],
          ],
        ),
    })),
    animations: [],
    casts: swings.map(({ step, player, move }) => ({
      step,
      player,
      move,
      powerId: 0,
      flags: pressedFlag,
      exhausted: false,
      parent: null,
    })),
    hitboxes: swings.map(({ player, move, step, hitboxAfterSteps = 5 }) => ({
      player,
      move,
      from: step + hitboxAfterSteps,
      steps: [[[0, 0, 0, 40, 40]], [[0, 0, 0, 40, 40]]],
    })),
    hurtboxes: [standingAt(1, 0), standingAt(2, targetX), standingAt(3, 0)],
  }
}

function droppedIn(swings: Swing[], hits: Hit[], extra: Extra = {}) {
  const timeline = timelineOf(swings, hits, extra)
  const read = readSwings(timeline, players)

  if (!read) {
    throw new Error('expected casts')
  }

  const drops = readDroppedFollowUps({ swings: read, hurtboxes: timelineFromReplay(timeline).hurtboxes }, 1)

  return drops.map(({ run, ...drop }) => ({ ...drop, startMs: run.startMs }))
}

const slight: Swing = { player: 1, step: 100, move: 'SwordSide' }
const sair = (step: number, extra: Partial<Swing> = {}): Swing => ({ player: 1, step, move: 'SwordAirSide', ...extra })
// the target can act at 131
const slightHit: Hit = { step: 110, attacker: 1, target: 2, move: 'SwordSide', stunSteps: 21 }

describe('a dropped follow-up', () => {
  test('missed when it could hit in the stun and came near', () => {
    expect(droppedIn([slight, sair(120)], [slightHit])).toEqual([
      { startMs: 110 * 16, after: 'slight', code: 'sair', hitMs: 125 * 16, lateSteps: 0 },
    ])
  })

  test('was late when it came after the stun by no more than the attacker waited', () => {
    // free at 120, pressed at 128, out at 136: 3 steps after the last true one, 133
    expect(droppedIn([slight, sair(128, { hitboxAfterSteps: 8 })], [slightHit])).toMatchObject([{ lateSteps: 3 }])
  })

  test('is not one that was too slow however fast it was pressed', () => {
    expect(droppedIn([slight, sair(120, { hitboxAfterSteps: 16 })], [slightHit])).toEqual([])
  })

  test('is not one that landed', () => {
    const sairHit = { step: 126, attacker: 1, target: 2, move: 'SwordAirSide', stunSteps: 20 }

    expect(droppedIn([slight, sair(120)], [slightHit, sairHit])).toEqual([])
  })

  test('is not one swung nowhere near the target', () => {
    expect(droppedIn([slight, sair(120)], [slightHit], { targetX: 600 })).toEqual([])
  })

  test('is not one pressed after the target could act', () => {
    expect(droppedIn([slight, sair(140)], [slightHit])).toEqual([])
  })

  test('belongs to the string it would have gone on from', () => {
    const nair = { player: 1, step: 140, move: 'SwordAir' }
    const sairHit = { step: 126, attacker: 1, target: 2, move: 'SwordAirSide', stunSteps: 25 }

    expect(droppedIn([slight, sair(120), nair], [{ ...slightHit, stunSteps: 14 }, sairHit])).toMatchObject([
      { startMs: 110 * 16, after: 'sair', code: 'nair' },
    ])
  })

  test('is not one that met the attack of the enemy', () => {
    const nlight = { player: 2, step: 115, move: 'SwordNeutral' }
    const clash = { step: 126, move: 'ClashLight', stunSteps: 20, weapon: 'null' }

    const met: Hit[] = [
      { ...clash, attacker: 1, target: 2 },
      { ...clash, attacker: 2, target: 1 },
    ]

    expect(droppedIn([slight, nlight, sair(120)], [slightHit])).toHaveLength(1)
    expect(droppedIn([slight, nlight, sair(120)], [slightHit, ...met])).toEqual([])
  })

  test('is not one after another enemy hit the attacker', () => {
    const nlight = { player: 3, step: 110, move: 'SwordNeutral' }
    const hitBack = { step: 116, attacker: 3, target: 1, move: 'SwordNeutral', stunSteps: 2 }

    expect(droppedIn([slight, nlight, sair(120)], [slightHit, hitBack])).toEqual([])
  })

  test('is counted once when the hit before it was on two enemies', () => {
    // they can act at 124 and 131
    const both = [{ ...slightHit, target: 3, stunSteps: 14 }, slightHit]

    expect(droppedIn([slight, sair(120)], both)).toHaveLength(1)
    // out at 128, late for the first and in time for the other
    expect(droppedIn([slight, sair(122, { hitboxAfterSteps: 6 })], both)).toMatchObject([{ lateSteps: 0 }])
  })

  test('is not a signature, which can be charged, unless it landed elsewhere in the match', () => {
    const ssig = (step: number) => ({ player: 1, step, move: 'SwordSmashSideHero' })
    const ssigHit = { step: 406, attacker: 1, target: 2, move: 'SwordSmashSideHero', stunSteps: 20 }

    expect(droppedIn([slight, ssig(120)], [slightHit])).toEqual([])
    expect(droppedIn([slight, ssig(120), ssig(400)], [slightHit, ssigHit])).toMatchObject([{ code: 'ssig' }])
  })

  test('could first hit when the same move did soonest, not when its hitbox is first tested', () => {
    const late = (hitSteps: number[]) =>
      droppedIn(
        [slight, sair(128), ...hitSteps.map((_, index) => sair(300 + index * 200))],
        [
          slightHit,
          ...hitSteps.map((steps, index) => ({
            step: 300 + index * 200 + steps,
            attacker: 1,
            target: 2,
            move: 'SwordAirSide',
            stunSteps: 20,
          })),
        ],
      ).map(({ lateSteps }) => lateSteps)

    expect(late([])).toEqual([0])
    // out at 134, a step past the last true one, 133
    expect(late([9, 6])).toEqual([1])
  })

  test('could first hit after the step or two a move reaches out', () => {
    const swings = [slight, sair(120)]
    const timeline = timelineOf(swings, [slightHit], {})
    const part: [number, number, number, number, number] = [0, 0, 0, 40, 40]

    const hitboxes = [{ player: 1, move: 'SwordAirSide', from: 123, steps: [[part], [], [], [part], [part], [part]] }]
    const read = readSwings({ ...timeline, hitboxes }, players)
    const { hurtboxes } = timelineFromReplay(timeline)

    expect(read && readDroppedFollowUps({ swings: read, hurtboxes }, 1)).toMatchObject([{ hitMs: 126 * 16 }])
  })

  test('is not one on an enemy already on the way out, whoever sent them', () => {
    for (const killer of [1, 3]) {
      expect(droppedIn([slight, sair(120)], [slightHit], { kos: [{ step: 128, player: 2, killer }] })).toEqual([])
    }

    expect(droppedIn([slight, sair(120)], [slightHit], { kos: [{ step: 300, player: 2, killer: 1 }] })).toEqual([])
    expect(droppedIn([slight, sair(120)], [slightHit], { kos: [{ step: 300, player: 2, killer: 3 }] })).toHaveLength(1)
  })

  test('is found after every hit of an exchange, not only the last', () => {
    const nlight = { player: 1, step: 150, move: 'SwordNeutral' }
    const nlightHit = { step: 155, attacker: 1, target: 2, move: 'SwordNeutral', stunSteps: 21 }

    expect(droppedIn([slight, sair(120), nlight], [slightHit, nlightHit])).toMatchObject([{ after: 'slight' }])
  })
})

test('the follow-up dropped most has every time it was, and the nearest wins when none was dropped more', () => {
  const dropOf = (after: string, code: string, lateSteps: number) => ({ after, code, lateSteps }) as DroppedFollowUp
  const [once, late, inTime] = [dropOf('dlight', 'nair', 0), dropOf('slight', 'rec', 4), dropOf('slight', 'rec', 1)]

  expect(mostDroppedOf([once, late, inTime])).toEqual([inTime, late])
  expect(mostDroppedOf([late, once])).toEqual([once])
  expect(mostDroppedOf([])).toEqual([])
})

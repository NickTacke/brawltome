import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { timelineFromReplay } from '@brawltome/replay-core'
import { readSwings } from '../src/components/match/page/replay/swings'
import { readDroppedFollowUps } from '../src/components/match/page/strings/dropped-follow-ups'

type Swing = { player: number; step: number; move: string; lengthSteps?: number; hitboxAfterSteps?: number }
type Hit = { step: number; attacker: number; target: number; move: string; stunSteps: number }

const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
]

const steps = 701
const still = Array.from({ length: steps }, () => 0)

function standingAt(slot: number, x: number) {
  const rest = still.slice(1)

  return { slot, from: 0, x: [x * 10, ...rest], y: still, lineX: still, lineY: still, radius: [300, ...rest] }
}

// swings and the hits they landed. both players stand at x 0 unless targetX moves the second
function timelineOf(swings: Swing[], hits: Hit[], targetX: number): ReplayTimelineInput {
  return {
    stepMs: 16,
    startStep: 0,
    endStep: steps,
    events: hits.map((hit) => ({ ...hit, type: 'hit', weapon: 'Sword', damage: 10, x: 0, y: 0 })),
    positions: { every: 1, slots: [] },
    state: players.map(({ slot }) => ({
      slot,
      animation: [],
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
      flags: 0,
      exhausted: false,
      parent: null,
    })),
    hitboxes: swings.map(({ player, move, step, hitboxAfterSteps = 5 }) => ({
      player,
      move,
      from: step + hitboxAfterSteps,
      steps: [[[0, 0, 0, 40, 40]], [[0, 0, 0, 40, 40]]],
    })),
    hurtboxes: [standingAt(1, 0), standingAt(2, targetX)],
  }
}

function droppedIn(swings: Swing[], hits: Hit[], targetX = 0) {
  const timeline = timelineOf(swings, hits, targetX)
  const read = readSwings(timeline, players)

  if (!read) {
    throw new Error('expected casts')
  }

  return readDroppedFollowUps(read, timelineFromReplay(timeline).hurtboxes)
}

const slight: Swing = { player: 1, step: 100, move: 'SwordSide' }
const sair = (step: number, extra: Partial<Swing> = {}): Swing => ({ player: 1, step, move: 'SwordAirSide', ...extra })
// the target can act at 131
const slightHit: Hit = { step: 110, attacker: 1, target: 2, move: 'SwordSide', stunSteps: 21 }

describe('a dropped follow-up', () => {
  test('missed when it could hit in the stun and came near', () => {
    expect(droppedIn([slight, sair(120)], [slightHit])).toEqual([
      { attacker: 1, startMs: 110 * 16, after: 'slight', code: 'sair', lateSteps: 0 },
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
    expect(droppedIn([slight, sair(120)], [slightHit], 600)).toEqual([])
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
})

import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import { castCode, hitCode } from '../src/components/match/page/replay/cast-code'
import { readTeamHits } from '../src/components/match/page/replay/team-hits'

function timelineOf(events: ReplayTimelineInput['events']): ReplayTimelineInput {
  return {
    stepMs: 16,
    startStep: 0,
    endStep: 10_000,
    stepZeroTime: 0,
    events,
    positions: { every: 1, slots: [] },
    state: [],
    animations: [],
  }
}

function hitAt(step: number, extra: Record<string, unknown> = {}) {
  return {
    step,
    type: 'hit',
    attacker: 1,
    target: 2,
    move: 'SwordAirSideCombo',
    weapon: 'Sword',
    damage: 5,
    teamDamage: true,
    x: 40,
    y: -20,
    ...extra,
  }
}

describe('a move named from the replay', () => {
  test('reads as players write it', () => {
    expect(hitCode('SwordAirSideCombo')).toBe('sair')
    expect(hitCode('SwordAirUpHeavy')).toBe('rec')
    expect(hitCode('BaseSmashDown')).toBe('dsig')
    expect(hitCode('GreatswordNN2Ender')).toBe('nender')
  })

  test('is a throw for a weapon in flight, which nobody pressed', () => {
    expect(hitCode('SwordThrown')).toBe('throw')
    expect(castCode('SwordThrown')).toBeNull()
  })

  test('keeps its own name when no rule knows it', () => {
    expect(hitCode('BaseDash')).toBe('basedash')
    expect(castCode('BaseDash')).toBeNull()
  })
})

describe('hits on a teammate', () => {
  test('of one move are one hit with all its damage, where it first landed', () => {
    const [hit, ...others] = readTeamHits(timelineOf([hitAt(100), hitAt(110, { x: 90 }), hitAt(120)]))

    expect(others).toHaveLength(0)
    expect(hit).toMatchObject({ timeMs: 1600, lastMs: 1920, code: 'sair', damage: 15, at: { x: 40, y: -20 } })
  })

  test('are apart when the move, the target or the time is another', () => {
    const events = [hitAt(100), hitAt(110, { target: 3 }), hitAt(120, { target: 3, move: 'SwordDown' }), hitAt(400)]

    expect(readTeamHits(timelineOf(events))).toHaveLength(4)
  })

  test('leave out hits on enemies, other events and hits without their players', () => {
    const events = [hitAt(100, { teamDamage: false }), hitAt(110, { target: undefined }), { step: 5, type: 'ko' }]

    expect(readTeamHits(timelineOf(events))).toHaveLength(0)
  })
})

import { describe, expect, test } from 'bun:test'
import type { OverlayName } from '@brawltome/match-drawing'
import { prepareMatch } from '@brawltome/match-drawing'
import { viewerSidekick, viewerTimeline } from '@brawltome/match-drawing/testing'
import type { Knockout } from '../src/knockouts'
import { sampleOf, sampler } from '../src/samples'
import { fightMomentsOf } from '../src/video/moments'

type Changes = Partial<Parameters<typeof prepareMatch>[0]>

const hit = { step: 200, type: 'hit' as const, attacker: 2, target: 1 }

function sampleIn(name: OverlayName | 'page', changes: Changes, knockouts: Knockout[] = []) {
  const match = prepareMatch({ ...viewerTimeline(), ...changes })

  return sampleOf(match, fightMomentsOf(match, knockouts), name)
}

describe('the picture of an overlay', () => {
  test('is of a hit, with the one who was hit alone where only they are drawn on', () => {
    expect(sampleIn('names', { events: [hit] })).toMatchObject({ step: 201, slots: [2, 1] })
    expect(sampleIn('stun', { events: [hit] })).toMatchObject({ step: 206, slots: [1] })
  })

  test('is of the step at which the hitbox was out', () => {
    const box = { kind: 'circle', x: 0, y: 0, r: 10 }
    const hitboxes = [{ slot: 2, from: 196, steps: [[box], [box], []] }] as unknown as Changes['hitboxes']

    expect(sampleIn('hitboxes', { events: [hit], hitboxes })).toMatchObject({ step: 197, slots: [2, 1] })
  })

  test('is of the hit that ended a stock for the path', () => {
    const events = [hit, { ...hit, step: 400 }]

    expect(sampleIn('path', { events }, [{ step: 450, slot: 1 }])).toMatchObject({ step: 400, slots: [2, 1] })
  })

  test('is of the hit whose hurtbox was tested', () => {
    const hurtboxes = [{ slot: 1, from: 300, x: [0], y: [0], lineX: [0], lineY: [9], radius: [10] }]
    const sample = sampleIn('hurtboxes', { events: [hit, { ...hit, step: 300 }], hurtboxes })

    expect(sample).toMatchObject({ step: 300, slots: [2, 1] })
  })

  test('is of a sidekick on its way with its player', () => {
    const sidekicks = [{ ...viewerSidekick(), slot: 2 }]

    expect(sampleIn('sidekicks', { events: [hit], sidekicks })).toMatchObject({ step: 465, slots: [2] })
  })

  test('is of the most buttons held before a hit', () => {
    const { state } = viewerTimeline()

    const input = [
      [0, []],
      [197, ['left', 'lightAttack']],
      [198, []],
    ] as unknown as (typeof state)[0]['input']

    expect(sampleIn('inputs', { events: [hit], state: state.map((each) => ({ ...each, input })) }).step).toBe(197)
  })

  test('is of the whole stage for its lines', () => {
    expect(sampleIn('stage', { events: [hit] }).slots).toEqual([])
  })

  test('is picked once for a match', () => {
    const match = prepareMatch({ ...viewerTimeline(), events: [hit] })
    const sampleFor = sampler(match, fightMomentsOf(match, []))

    expect(sampleFor('names')).toBe(sampleFor('names'))
  })

  test('is of a player in the middle of a match without a hit', () => {
    for (const name of ['names', 'hitboxes', 'hurtboxes', 'inputs', 'trail', 'stun', 'sidekicks', 'page'] as const) {
      expect(sampleIn(name, { events: [] }).slots).toHaveLength(1)
    }
  })
})

import { describe, expect, test } from 'bun:test'
import { hurtboxTracksOf } from '../src/hurtboxes.ts'
import { hurtboxesAt } from '../src/index.ts'
import { replayHurtboxes } from './replay-timeline-fixture.ts'

describe('hurtboxTracksOf', () => {
  test('sums the changes into a capsule in level units, the line from one end to the other', () => {
    const tracks = hurtboxTracksOf(replayHurtboxes())

    expect(tracks['1']).toEqual({
      from: 20,
      capsules: [
        { fromX: 50, fromY: -30, toX: 50, toY: -70, radius: 25 },
        null,
        { fromX: 51, fromY: -30, toX: 51, toY: -70, radius: 25 },
      ],
    })
  })

  test('a change after an untested step counts from the last tested one', () => {
    const tracks = hurtboxTracksOf([
      {
        slot: 2,
        from: 0,
        x: [100, null, null, 5],
        y: [0, null, null, -5],
        lineX: [0, null, null, 3],
        lineY: [-10, null, null, 0],
        radius: [40, null, null, 0],
      },
    ])

    expect(tracks['2']?.capsules[3]).toEqual({ fromX: 10.5, fromY: -0.5, toX: 10.8, toY: -1.5, radius: 4 })
  })

  test('a step any list leaves untested has no capsule', () => {
    const tracks = hurtboxTracksOf([{ slot: 1, from: 0, x: [10], y: [10], lineX: [0], lineY: [0], radius: [null] }])

    expect(tracks['1']?.capsules).toEqual([null])
  })
})

describe('hurtboxesAt', () => {
  const timeline = {
    hurtboxes: hurtboxTracksOf([
      ...replayHurtboxes(),
      { slot: 2, from: 21, x: [900], y: [0], lineX: [0], lineY: [-500], radius: [300] },
    ]),
  }

  test("lists each tested player's capsule at the step, between steps too", () => {
    expect(hurtboxesAt(timeline, 21.5)).toEqual([{ slot: 2, fromX: 90, fromY: 0, toX: 90, toY: -50, radius: 30 }])
    expect(hurtboxesAt(timeline, 22).map((hurtbox) => hurtbox.slot)).toEqual([1])
  })

  test('finds none before a track, after it, or without hurtboxes', () => {
    expect(hurtboxesAt(timeline, 19)).toEqual([])
    expect(hurtboxesAt(timeline, 40)).toEqual([])
    expect(hurtboxesAt({}, 20)).toEqual([])
  })
})

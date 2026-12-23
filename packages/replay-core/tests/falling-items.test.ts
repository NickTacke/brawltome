import { expect, test } from 'bun:test'
import type { ReplayObject } from '../src/index.ts'
import { objectsAt, timelineFromReplay } from '../src/index.ts'
import { replayTimeline } from './replay-timeline-fixture.ts'

// eight frames, a frame every 2.5 steps: a turn takes 20
const framesOf = (name: string, runs: ReplayObject['animation'], steps: number[]) => {
  const [object] = replayTimeline().objects

  if (!object) {
    throw new Error('the fixture has no object')
  }

  const timeline = timelineFromReplay({
    ...replayTimeline(),
    objects: [{ ...object, from: 20, to: 100, animation: runs }],
    objectAnimations: [
      { class: 'a_WeaponAxe', name },
      { class: 'a_WeaponAxe', name: 'Land' },
    ],
  })

  return steps.map((step) => objectsAt(timeline, step)[0]?.frame)
}

const thrown: ReplayObject['animation'] = [
  [20, 0, 0, 0.4],
  [40, 0, 7, 0],
]

test('a thrown weapon starts its fall again each time it plays out', () => {
  expect(framesOf('Fall', thrown, [39, 40, 45, 59, 60, 99])).toEqual([7, 0, 2, 7, 0, 7])
})

test('a turn takes whole steps, up to the one its last frame ends in', () => {
  const uneven: ReplayObject['animation'] = [
    [20, 0, 0, 0.38],
    [42, 0, 7, 0],
  ]

  // eight frames at 0.38 a step take 21.05 steps
  expect(framesOf('Fall', uneven, [42, 63, 64])).toEqual([0, 7, 0])
})

test('it turns until its next animation', () => {
  expect(framesOf('Fall', [...thrown, [50, 1, 0, 1]], [45, 50, 52])).toEqual([2, 0, 2])
})

test('other animations stay on their last frame', () => {
  expect(framesOf('InitSpawn', thrown, [40, 60])).toEqual([7, 7])
})

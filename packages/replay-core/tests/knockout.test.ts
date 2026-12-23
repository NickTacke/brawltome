import { describe, expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { poseAt } from '../src/index.ts'

// falling out of the level at step 100, with the fall still their animation until the sidekick brings them back
const timelineWith = (after: Array<[number, string]>): Timeline => ({
  stepMs: 16,
  startStep: 0,
  endStep: 400,
  animations: [
    ['a__Animation', 'Fall'],
    ['a__Animation', 'RespawnCarry'],
  ],
  positions: { every: 4, '1': { from: 0, x: [0], y: [0] } },
  state: {
    '1': {
      animation: [
        [0, 0, 0, 1],
        [110, 1, 0, 1],
      ],
      status: [[0, 'live'], ...after],
    },
  },
})

describe('a knocked out player', () => {
  test('is gone from the step of the KO until they start their way back', () => {
    const timeline = timelineWith([[100, 'ko']])

    expect(poseAt(timeline, '1', 99)).toBeDefined()
    expect(poseAt(timeline, '1', 100)).toBeUndefined()
    expect(poseAt(timeline, '1', 109.9)).toBeUndefined()
    expect(poseAt(timeline, '1', 110)?.animationIndex).toBe(1)
  })

  test('stays away after their last stock', () => {
    const timeline = timelineWith([[100, 'eliminated']])

    expect(poseAt(timeline, '1', 100)).toBeUndefined()
    expect(poseAt(timeline, '1', 390)).toBeUndefined()
  })

  test('is still drawn before the match and while respawning', () => {
    const timeline = timelineWith([[200, 'respawning']])

    expect(poseAt(timeline, '1', 200)).toBeDefined()
  })
})

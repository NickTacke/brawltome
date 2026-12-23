import { describe, expect, test } from 'bun:test'
import type { Timeline } from '../src/index.ts'
import { poseAt } from '../src/index.ts'

// knocked out at step 100. out of the top the fall goes on for a while before the sidekick comes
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
        [122, 1, 0, 1],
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
    expect(poseAt(timeline, '1', 121.9)).toBeUndefined()
    expect(poseAt(timeline, '1', 122)?.animationIndex).toBe(1)
  })

  test('stays away after their last stock', () => {
    const timeline = timelineWith([[100, 'eliminated']])

    expect(poseAt(timeline, '1', 100)).toBeUndefined()
    expect(poseAt(timeline, '1', 390)).toBeUndefined()
  })

  test('is still drawn while respawning', () => {
    const timeline = timelineWith([
      [100, 'ko'],
      [200, 'respawning'],
    ])

    expect(poseAt(timeline, '1', 200)).toBeDefined()
  })

  test('is still drawn before the match, which the game counts as a KO too', () => {
    const timeline = timelineWith([])

    const spawning: Timeline = {
      ...timeline,
      state: {
        '1': {
          animation: [[0, 0, 0, 1]],
          status: [
            [0, 'spawning'],
            [16, 'ko'],
          ],
        },
      },
    }

    expect(poseAt(spawning, '1', 20)).toBeDefined()
  })
})

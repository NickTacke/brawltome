import { describe, expect, test } from 'bun:test'
import { freeText, stunRunsOf } from '../src/components/learn/entry/stun-runs'

describe('a stun bar', () => {
  test('is cut where they came free', () => {
    expect(stunRunsOf([true, true, false, false, false, true])).toEqual([
      { isFree: false, steps: 2 },
      { isFree: true, steps: 3 },
      { isFree: false, steps: 1 },
    ])
  })

  test('says when the gap was too short to use', () => {
    expect(freeText(8)).toBe('free for 8 frames')
    expect(freeText(1)).toBe('free for 1 frame, too short to dodge')
  })
})

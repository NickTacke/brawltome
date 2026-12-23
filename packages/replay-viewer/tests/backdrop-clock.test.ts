// which frame of a level's animated background shows at a tick of 16 ms, as the game's own clock turns them
import { describe, expect, test } from 'bun:test'
import { backdropFrameAt } from '../src/brawltome-art/backdrop-clock'

const loop = { frameCount: 100, startFrame: 0, plays: 0 }

const framesOver = (ticks: number, round: Parameters<typeof backdropFrameAt>[1]) =>
  Array.from({ length: ticks }, (_, tick) => backdropFrameAt(tick, round))

describe('the frame of an animated background', () => {
  test('turns 24 times a second, and the game has ticked once at the first step', () => {
    expect(framesOver(9, loop)).toEqual([0, 0, 1, 1, 1, 2, 2, 3, 3])
    // 1000 ms are 62.5 ticks
    expect(backdropFrameAt(61, loop)).toBe(23)
    expect(backdropFrameAt(62, loop)).toBe(24)
  })

  test('starts at its own offset', () => {
    expect(framesOver(4, { ...loop, startFrame: 60 })).toEqual([60, 60, 61, 61])
  })

  // 100 frames are 260.4 ticks: the round turns at the 261st and the next one counts from there
  test('starts over at the first frame, without what it was past the last', () => {
    expect(backdropFrameAt(259, loop)).toBe(99)
    expect(backdropFrameAt(260, loop)).toBe(0)
    expect(backdropFrameAt(262, loop)).toBe(0)
    expect(backdropFrameAt(263, loop)).toBe(1)
    expect(backdropFrameAt(260 + 261 * 50, loop)).toBe(0)
    expect(backdropFrameAt(259 + 261 * 50, loop)).toBe(99)
  })

  test('goes on from an offset to the end, and then plays whole rounds', () => {
    const late = { ...loop, startFrame: 98 }

    expect(framesOver(9, late)).toEqual([98, 98, 99, 99, 99, 0, 0, 0, 1])
  })

  test('is gone after the rounds it was given, which start at the first frame whatever its offset', () => {
    const once = { frameCount: 10, startFrame: 5, plays: 1 }

    expect(framesOver(4, once)).toEqual([0, 0, 0, 1])
    expect(backdropFrameAt(26, once)).toBe(9)
    expect(backdropFrameAt(27, once)).toBeUndefined()
    expect(backdropFrameAt(27, { ...once, plays: 2 })).toBe(0)
  })

  test('is the same for a tick however the match got there, and between two ticks', () => {
    expect(backdropFrameAt(1234.9, loop)).toBe(backdropFrameAt(1234, loop))
    expect(backdropFrameAt(-3, loop)).toBe(0)
  })
})

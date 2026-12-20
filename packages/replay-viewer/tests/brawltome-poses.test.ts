import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { BubbleDrawing, ObjectDrawing, PlayerDrawing } from '../src/art-adapter'
import {
  animationIndexes,
  animationIndexOf,
  bubblePoseOf,
  objectLooksOf,
  objectPoseOf,
  playerPoseOf,
} from '../src/brawltome-art/poses'
import { viewerTimeline } from './fixture'

const names: Array<[string, string]> = [
  ['a__AnimationJaeyun', 'Run'],
  ['a__AnimationJaeyun', 'Idle'],
  ['a__AnimationWuShang', 'Run'],
]

const indexes = animationIndexes(names)

function playerDrawing(over: Partial<PlayerDrawing> = {}): PlayerDrawing {
  return {
    slot: 1,
    color: '#ff0000',
    animation: { index: 0, class: 'a__AnimationJaeyun', name: 'Run', frame: 3 },
    look: undefined,
    facingRight: true,
    weapon: 'Sword',
    x: 120,
    y: -40,
    scale: 0.5,
    tint: undefined,
    state: { damage: 0, stocks: 3 } as PlayerDrawing['state'],
    inBubble: false,
    step: 10,
    ...over,
  }
}

function objectDrawing(over: Partial<ObjectDrawing> = {}): ObjectDrawing {
  return {
    index: 2,
    animation: { index: 0, class: 'a__AnimationWuShang', name: 'Run', frame: 1 },
    file: 'Gfx_WuShang.swf',
    className: 'a__AnimationWuShang',
    look: undefined,
    matrix: [1, 0, 0, 1, 5, 6],
    alpha: 0.5,
    behind: true,
    owner: 3,
    ownerColor: '#00ff00',
    scale: 0.5,
    step: 10,
    ...over,
  }
}

describe('the animation index', () => {
  test('comes from the manifest, which lists the match in the timeline order', () => {
    expect(animationIndexOf(indexes, playerDrawing().animation)).toBe(0)
    expect(animationIndexOf(indexes, { index: 9, class: 'a__AnimationWuShang', name: 'Run', frame: 0 })).toBe(2)
  })

  test('keeps a name listed twice on its first index', () => {
    const twice = animationIndexes([...names, ['a__AnimationJaeyun', 'Run']])

    expect(twice.get('a__AnimationJaeyun\nRun')).toBe(0)
  })

  test("falls back to the timeline's own index for a name the manifest does not list", () => {
    expect(animationIndexOf(indexes, { index: 7, class: 'a__AnimationOrb', name: 'Spin', frame: 0 })).toBe(7)
  })
})

describe('an object look', () => {
  // the viewer reads a look out of the timeline's objectLooks, which the site's playback leaves empty, so the look
  // has to come off the object itself or every object draws with the art of no look at all
  test('comes off the timeline object, not its empty objectLooks', () => {
    const timeline: ReplayTimelineInput = viewerTimeline()
    const first = (timeline.objects ?? [])[0]

    const objects: NonNullable<ReplayTimelineInput['objects']> = [
      { ...first, look: 4 },
      { ...first, look: null },
      { ...first, look: undefined },
    ]

    expect(objectLooksOf({ ...timeline, objects })).toEqual(['4', '-', '-'])
  })

  test('is the one the pose is drawn with', () => {
    expect(objectPoseOf(objectDrawing(), indexes, ['-', '-', '6']).look).toBe('6')
    expect(objectPoseOf(objectDrawing({ index: 11 }), indexes, ['-']).look).toBe('-')
  })
})

describe('a player pose', () => {
  test('carries the look, the weapon, the facing and the tint', () => {
    const tint = { multiply: [0.5, 0.5, 0.5], add: [10, 0, 0] } as PlayerDrawing['tint']
    const drawing = playerDrawing({ look: { index: 2, look: { customArt: [], colorSwaps: [] } }, tint })

    expect(playerPoseOf(drawing, indexes)).toEqual({
      animationIndex: 0,
      frame: 3,
      facingRight: true,
      x: 120,
      y: -40,
      weapon: 'Sword',
      look: 2,
      tint,
    })
  })

  test('has no look when the timeline records none', () => {
    expect(playerPoseOf(playerDrawing(), indexes).look).toBeUndefined()
  })

  test('holds a part-way frame on the frame the art has', () => {
    const drawing = playerDrawing({ animation: { index: 0, class: 'a__AnimationJaeyun', name: 'Run', frame: 3.75 } })

    expect(playerPoseOf(drawing, indexes).frame).toBe(3)
  })
})

test('an object pose keeps its matrix, alpha, owner and layer', () => {
  expect(objectPoseOf(objectDrawing(), indexes, [])).toEqual({
    index: 2,
    animationIndex: 2,
    look: '-',
    frame: 1,
    matrix: [1, 0, 0, 1, 5, 6],
    alpha: 0.5,
    behind: true,
    owner: 3,
  })
})

describe('the off-screen bubble', () => {
  const bubble: BubbleDrawing = {
    slot: 1,
    color: '#ff0000',
    x: 100,
    y: 200,
    radius: 165,
    angle: 90,
    alpha: 0.5,
    scale: 0.5,
  }

  test('is an object of its own, in no look, at the bubble', () => {
    const pose = bubblePoseOf(bubble, 111)
    const [a, b, c, d, e, f] = pose.matrix

    expect({ index: pose.index, animationIndex: pose.animationIndex, look: pose.look, alpha: pose.alpha }).toEqual({
      index: -1,
      animationIndex: 111,
      look: '-',
      alpha: 0.5,
    })

    expect([e, f]).toEqual([100, 200])
    expect([a, b, c, d].map((value) => Math.round(value))).toEqual([0, 1, -1, 0])
  })

  test('turns to the arrow pointing right without turning the art', () => {
    expect(bubblePoseOf({ ...bubble, angle: 0 }, 111).matrix).toEqual([1, 0, -0, 1, 100, 200])
  })
})

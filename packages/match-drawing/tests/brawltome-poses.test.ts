import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineInput } from '@brawltome/replay-core'
import type { BubbleDrawing, ObjectDrawing, PlayerDrawing } from '../src/art-adapter'
import {
  animationIndexOf,
  artAnimations,
  bubblePoseOf,
  objectLooksOf,
  objectPoseOf,
  playerPoseOf,
  shownAtFirst,
} from '../src/brawltome-art/poses'
import { viewerTimeline } from './support/fixture'

const names: Array<[string, string]> = [
  ['a__AnimationJaeyun', 'Run'],
  ['a__AnimationJaeyun', 'Idle'],
  ['a__AnimationWuShang', 'Run'],
]

const animations = artAnimations(names)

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
    tilt: undefined,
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
    tint: undefined,
    behind: true,
    owner: 3,
    ownerColor: '#00ff00',
    scale: 0.5,
    step: 10,
    ...over,
  }
}

describe('the animation index', () => {
  test("is the drawing's own where the manifest names the same animation", () => {
    expect(animationIndexOf(animations, playerDrawing().animation)).toBe(0)
  })

  test('keeps an animation listed twice on the entry the drawing names', () => {
    const twice = artAnimations([...names, ['a__AnimationJaeyun', 'Run']])
    const second = { index: 3, class: 'a__AnimationJaeyun', name: 'Run', frame: 0 }

    expect(animationIndexOf(twice, second)).toBe(3)
    expect(animationIndexOf(twice, { ...second, index: 9 })).toBe(0)
  })

  test('comes from the name where the manifest numbers the animations differently', () => {
    expect(animationIndexOf(animations, { index: 9, class: 'a__AnimationWuShang', name: 'Run', frame: 0 })).toBe(2)
    expect(animationIndexOf(animations, { index: 1, class: 'a__AnimationWuShang', name: 'Run', frame: 0 })).toBe(2)
  })

  test("falls back to the timeline's own index for a name the manifest does not list", () => {
    expect(animationIndexOf(animations, { index: 7, class: 'a__AnimationOrb', name: 'Spin', frame: 0 })).toBe(7)
  })
})

describe('the animations a match shows at first', () => {
  const shown = (timeline: ReplayTimelineInput) =>
    shownAtFirst(timeline, animations).map(({ slot, indexes }) => [slot, [...indexes]])

  // the fixture's runs, with one more for player 1 that starts at a step; 5 s are 312.5 steps of 16 ms
  const timelineWith = (step: number, startStep = 0): ReplayTimelineInput => {
    const timeline = viewerTimeline()
    const [first, second] = timeline.state

    if (!first || !second) {
      throw new Error('shown at first: the fixture has two players')
    }

    const runs: typeof first.animation = [...first.animation, [step, 1, 0, 1]]

    return { ...timeline, startStep, state: [second, { ...first, animation: runs }] }
  }

  const [runIndex, idleIndex] = ['Run', 'Idle'].map((name, index) =>
    animationIndexOf(animations, { index, class: 'a__Animation', name, frame: 0 }),
  )

  test('are the ones that start in the first five seconds, by the player and not by their place', () => {
    expect(shown(timelineWith(312))).toEqual([
      ['2', [idleIndex]],
      ['1', [runIndex, idleIndex]],
    ])

    expect(shown(timelineWith(313))).toEqual([
      ['2', [idleIndex]],
      ['1', [runIndex]],
    ])
  })

  test('leave out one that is over before the match starts', () => {
    expect(shown(timelineWith(50, 60))).toEqual([
      ['2', [idleIndex]],
      ['1', [idleIndex]],
    ])
  })
})

describe('an object look', () => {
  // the replay api's timeline carries objectLooks and the viewer reads the look out of them; the site's trimmed
  // playback drops them, and then the look has to come off the object itself or every object draws in no look
  test('comes off the timeline object for a timeline without objectLooks', () => {
    const timeline: ReplayTimelineInput = viewerTimeline()
    const first = (timeline.objects ?? [])[0]

    const objects: NonNullable<ReplayTimelineInput['objects']> = [
      { ...first, look: 4 },
      { ...first, look: null },
      { ...first, look: undefined },
    ]

    expect(objectLooksOf({ ...timeline, objects })).toEqual([4, null, null])
  })

  test('is the one the viewer passes on, where the timeline has the looks', () => {
    const drawing = objectDrawing({ look: { index: 1, look: { customArt: [], colorSwaps: [] } } })

    expect(objectPoseOf(drawing, animations, [null, null, 6]).look).toBe('1')
  })

  test('falls back to the timeline object, and to no look at all', () => {
    expect(objectPoseOf(objectDrawing(), animations, [null, null, 6]).look).toBe('6')
    expect(objectPoseOf(objectDrawing({ index: 11 }), animations, [null]).look).toBe('-')
  })
})

describe('a player pose', () => {
  test('carries the look, the weapon, the facing, the tint and the tilt', () => {
    const tint = { multiply: [0.5, 0.5, 0.5], add: [10, 0, 0] } as PlayerDrawing['tint']
    const tilt = { angle: 1, x: 20, y: -80 }
    const drawing = playerDrawing({ look: { index: 2, look: { customArt: [], colorSwaps: [] } }, tint, tilt })

    expect(playerPoseOf(drawing, animations)).toEqual({
      animationIndex: 0,
      frame: 3,
      facingRight: true,
      x: 120,
      y: -40,
      weapon: 'Sword',
      look: 2,
      tint,
      tilt,
    })
  })

  test('has no look when the timeline records none', () => {
    expect(playerPoseOf(playerDrawing(), animations).look).toBeUndefined()
  })

  test('holds a part-way frame on the frame the art has', () => {
    const drawing = playerDrawing({ animation: { index: 0, class: 'a__AnimationJaeyun', name: 'Run', frame: 3.75 } })

    expect(playerPoseOf(drawing, animations).frame).toBe(3)
  })
})

test('an object pose keeps its matrix, alpha, owner and layer', () => {
  expect(objectPoseOf(objectDrawing(), animations, [])).toEqual({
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

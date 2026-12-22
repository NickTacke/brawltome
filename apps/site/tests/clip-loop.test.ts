import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { timelineFromReplay } from '@brawltome/replay-core'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { clipOfOpening, loopOf } from '../src/components/match/page/clips/clip'
import type { ClipLoop } from '../src/components/match/page/clips/clip-loop'
import { playClipLoop, showClipStill } from '../src/components/match/page/clips/clip-loop'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readMatchReplay } from '../src/components/match/page/replay/match-replay'
import { stepOfTime } from '../src/components/match/viewer/use-viewer-review'
import { readTeamKoMatch } from './match-fixtures'

const { insights, timeline: source } = readTeamKoMatch()
const story = readMatchStory(insights)
const replay = readMatchReplay({ insights, story, teamHits: [], source, timeline: timelineFromReplay(source) })
const opening = story.openings.find(({ hits }) => hits.length > 2)

if (!replay || !opening) {
  throw new Error('the fixture has a replay and a string')
}

const clip = clipOfOpening(story, opening)
const { fromMs, toMs } = loopOf(clip)
// a canvas has a size on the page, which the picture is made for
const canvas = { clientWidth: 320, clientHeight: 180, width: 320, height: 180 } as HTMLCanvasElement
const before = { requestAnimationFrame: globalThis.requestAnimationFrame, now: performance.now }

let frames: FrameRequestCallback[] = []
let nowMs = 0
let hasArt = true
let arePicturesSlow = false
let steps: number[] = []
let seen: Array<{ progress: number; landed: number }> = []
let ends = 0
let stop = () => {}

const viewer = {
  // as the viewer answers: a picture that stays is one to draw again while a map or a portrait is slow
  drawStill: (_canvas: unknown, { step, isMoving }: { step: number; isMoving?: boolean }) => {
    steps.push(step)

    return hasArt && (isMoving === true || !arePicturesSlow)
  },
} as unknown as ReplayViewerHandle

const loop: ClipLoop = {
  canvas,
  viewer,
  replay,
  clip,
  onFrame: (progress, landed) => seen.push({ progress, landed }),
  onEnd: () => {
    ends += 1
  },
}

function frame(passedMs: number): void {
  const waiting = frames

  frames = []
  nowMs += passedMs

  for (const run of waiting) {
    run(nowMs)
  }
}

beforeEach(() => {
  frames = []
  steps = []
  seen = []
  nowMs = 0
  ends = 0
  hasArt = true
  arePicturesSlow = false
  performance.now = () => nowMs

  Object.assign(globalThis, {
    window: { devicePixelRatio: 1 },
    requestAnimationFrame: (run: FrameRequestCallback) => frames.push(run),
  })
})

afterEach(() => {
  stop()
  performance.now = before.now
  Object.assign(globalThis, { requestAnimationFrame: before.requestAnimationFrame })
  Reflect.deleteProperty(globalThis, 'window')
})

describe('a clip in the mini player', () => {
  test('plays from a little before its first hit to its end, and starts over', () => {
    stop = playClipLoop(loop)

    for (let passed = 0; passed <= toMs - fromMs + 40; passed += 20) {
      frame(20)
    }

    expect(steps[0]).toBe(stepOfTime(source, fromMs))
    expect(Math.max(...steps)).toBe(stepOfTime(source, toMs))
    expect(seen[0]?.landed).toBe(0)
    expect(Math.max(...seen.map(({ landed }) => landed))).toBe(clip.hits.length)
    expect(ends).toBe(1)

    frame(20)
    expect(steps.at(-1)).toBeLessThan(stepOfTime(source, clip.startMs))
  })

  test('plays on while a map or a portrait is slow', () => {
    arePicturesSlow = true
    stop = playClipLoop(loop)
    frame(20)
    frame(20)
    frame(20)

    expect(new Set(steps).size).toBeGreaterThan(1)
  })

  test('the picture for less motion is drawn again until slow pictures are there', () => {
    arePicturesSlow = true
    stop = showClipStill(loop)
    frame(20)
    frame(20)
    expect(steps).toHaveLength(2)

    arePicturesSlow = false
    frame(20)
    frame(20)
    expect(steps).toHaveLength(3)
  })

  test('waits for its art, and skips nothing after a pause', () => {
    hasArt = false
    stop = playClipLoop(loop)
    frame(20)
    frame(20)
    expect(new Set(steps).size).toBe(1)

    hasArt = true
    frame(60_000)
    frame(20)
    expect((steps.at(-1) ?? 0) - (steps[0] ?? 0)).toBeLessThanOrEqual(4)
  })

  test('draws nothing more once it is stopped', () => {
    stop = playClipLoop(loop)
    frame(20)
    stop()
    frame(20)
    frame(20)

    expect(steps).toHaveLength(1)
  })

  test('is one picture of the first hit for who wants less motion', () => {
    hasArt = false
    stop = showClipStill(loop)
    frame(20)
    hasArt = true
    frame(20)
    frame(20)

    expect(steps).toHaveLength(2)
    expect(new Set(steps).size).toBe(1)
    expect(seen.at(-1)?.landed).toBe(clip.hits.length)
  })
})

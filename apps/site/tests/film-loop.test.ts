import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { timelineFromReplay } from '@brawltome/replay-core'
import type { ReplayViewerHandle, StillOptions } from '@brawltome/replay-viewer'
import { clipOfOpening } from '../src/components/match/page/clips/clip'
import type { Film } from '../src/components/match/page/film/film-loop'
import { playFilm, showFilmStill } from '../src/components/match/page/film/film-loop'
import { planOf } from '../src/components/match/page/film/pace'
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
const plan = planOf(clip)
const before = { requestAnimationFrame: globalThis.requestAnimationFrame, now: performance.now }

let frames: FrameRequestCallback[] = []
let nowMs = 0
let hasArt = true
let drawn: Array<{ step: number; isMoving: boolean }> = []
let asked: StillOptions[] = []
let copies = 0
let seen: Array<{ progress: number; landed: number }> = []
let wholes = 0
let ends = 0
let pauses = 0
let stops: Array<() => void> = []

// a canvas has a size on the page, which the picture is made for
const canvasOf = (onCopy: () => void) =>
  ({
    clientWidth: 320,
    clientHeight: 180,
    width: 320,
    height: 180,
    style: {},
    getContext: () => ({ drawImage: onCopy }),
  }) as unknown as HTMLCanvasElement

const viewer = {
  pause: () => {
    pauses += 1
  },
  // as the viewer answers: false while art of the picture is still on its way
  drawStill: (_canvas: unknown, options: StillOptions) => {
    const { step, isMoving } = options

    asked.push(options)
    drawn.push({ step, isMoving: isMoving === true })

    return hasArt
  },
} as unknown as ReplayViewerHandle

const filmOf = (): Film => ({
  shown: canvasOf(() => {
    copies += 1
  }),
  draft: canvasOf(() => {}),
  viewer,
  replay,
  clip,
  onFrame: (progress, landed) => seen.push({ progress, landed }),
  onWhole: () => {
    wholes += 1
  },
  onEnd: () => {
    ends += 1
  },
})

function frame(passedMs: number): void {
  const waiting = frames

  frames = []
  nowMs += passedMs

  for (const run of waiting) {
    run(nowMs)
  }
}

function play(film = filmOf()): Film {
  stops.push(playFilm(film))

  return film
}

beforeEach(() => {
  frames = []
  drawn = []
  asked = []
  seen = []
  stops = []
  nowMs = 0
  copies = 0
  wholes = 0
  ends = 0
  pauses = 0
  hasArt = true
  performance.now = () => nowMs

  Object.assign(globalThis, {
    window: { devicePixelRatio: 1 },
    requestAnimationFrame: (run: FrameRequestCallback) => frames.push(run),
  })
})

afterEach(() => {
  for (const stop of stops) {
    stop()
  }

  performance.now = before.now
  Object.assign(globalThis, { requestAnimationFrame: before.requestAnimationFrame })
})

describe('a film that plays', () => {
  test('stops the replay, so one picture moves, which a still does not', () => {
    stops.push(showFilmStill(filmOf()))
    expect(pauses).toBe(0)

    play()
    expect(pauses).toBe(1)
  })

  test('shows nothing until its first picture is whole, and that one is a still', () => {
    hasArt = false
    play()
    frame(16)
    frame(16)

    expect([copies, wholes, seen.length]).toEqual([0, 0, 0])
    expect(drawn.every(({ isMoving }) => !isMoving)).toBe(true)

    hasArt = true
    frame(16)

    expect([copies, wholes]).toEqual([1, 1])
  })

  test('keeps the last whole picture and the clock while art is on its way', () => {
    play()
    frame(16)
    frame(16)

    hasArt = false
    frame(16)

    const atStep = drawn.at(-1)?.step

    frame(16)
    frame(16)

    expect(copies).toBe(3)
    expect(drawn.at(-1)?.step).toBe(atStep ?? Number.NaN)
  })

  test('moves once its first picture is on show, from the start of its plan', () => {
    play()
    frame(16)
    frame(16)
    frame(16)

    expect(drawn[0]).toEqual({ step: stepOfTime(source, plan.fromMs), isMoving: false })
    expect(drawn.at(-1)?.isMoving).toBe(true)
    expect(seen.at(-1)?.progress).toBeGreaterThan(0)
  })

  test('has over it what the replay has switched on, and nothing of its own', () => {
    play()
    frame(16)
    frame(16)

    expect(asked.length).toBeGreaterThan(1)

    for (const { showOverlays, drawOverlay } of asked) {
      expect([showOverlays, drawOverlay]).toEqual([true, undefined])
    }
  })

  test('says when it has reached its end, and starts again at once', () => {
    play()

    for (let passed = 0; passed < 8000 && ends === 0; passed += 40) {
      frame(40)
    }

    expect(ends).toBe(1)
    expect(seen.at(-1)).toEqual({ progress: 1, landed: clip.hits.length })

    frame(40)

    expect(drawn.at(-1)?.step).toBe(stepOfTime(source, plan.fromMs))
  })

  test('is there with its first picture at once, and never fades', () => {
    const film = play()

    expect([copies, wholes]).toEqual([1, 1])

    for (let passed = 0; passed < 4000; passed += 40) {
      frame(40)
    }

    expect(film.shown.style.opacity ?? '').toBe('')
  })

  test('waits while a film that came after it plays, so one picture moves', () => {
    play()
    frame(16)

    const stopSecond = playFilm(filmOf())
    const drawnBefore = drawn.length

    frame(16)
    frame(16)

    // only the one that came last has drawn
    expect(drawn.length - drawnBefore).toBe(2)
    expect(wholes).toBe(2)

    stopSecond()
    frame(16)

    expect(drawn.length - drawnBefore).toBe(3)
  })
})

describe('a film for who asked for less motion', () => {
  test('is the first hit, standing, with every move lit', () => {
    stops.push(showFilmStill(filmOf()))
    frame(16)
    frame(16)
    frame(16)

    expect(drawn).toEqual([{ step: stepOfTime(source, clip.startMs + 34), isMoving: false }])
    expect([copies, wholes, ends]).toEqual([1, 1, 0])
    expect(seen).toEqual([{ progress: 0, landed: clip.hits.length }])
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { holdMs } from '../src/components/match/review/review-phase'
import type { Review } from '../src/components/match/review/use-review'
import { useReview } from '../src/components/match/review/use-review'
import type { Playback } from '../src/components/match/stage/use-playback'
import { usePlayback } from '../src/components/match/stage/use-playback'
import { readInsights } from './match-fixtures'

// a review stepping through stops on the match clock, in a browser-like dom, run frame by frame by the test

const durationMs = 10_000
const frameMs = 100
// two stops far enough apart that the review heads for the second only after playing past the first
const stops = readInsights('duel-a').insights.moments.slice(0, 2)
const firstStopMs = stops[0]?.timeMs ?? 0
const secondStopMs = stops[1]?.timeMs ?? 0

const waitingFrames = new Map<number, FrameRequestCallback>()
let nextFrameId = 1
let frameNowMs = 0

function runFrame(): void {
  frameNowMs += frameMs

  const callbacks = [...waitingFrames.values()]

  waitingFrames.clear()

  act(() => {
    for (const callback of callbacks) {
      callback(frameNowMs)
    }
  })
}

type Reviewed = { playback: Playback; review: Review }

// the hooks' latest results, as the component last rendered them
let latest: Reviewed
let root: Root

function Reviewing({ onRender }: { onRender: (reviewed: Reviewed) => void }) {
  const playback = usePlayback(durationMs)
  const review = useReview(stops, playback, true)

  onRender({ playback, review })

  return null
}

function keep(reviewed: Reviewed): void {
  latest = reviewed
}

// runs frames until the clock stops, and says how far it moved in each
function playUntilPaused(): number[] {
  const stepsMs: number[] = []

  for (let frame = 0; frame < 100 && latest.playback.isPlaying; frame++) {
    const beforeMs = latest.playback.timeMs

    runFrame()
    stepsMs.push(latest.playback.timeMs - beforeMs)
  }

  return stepsMs
}

const swappedGlobals = ['requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>

beforeAll(() => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  globalThis.requestAnimationFrame = (callback) => {
    const id = nextFrameId++

    waitingFrames.set(id, callback)

    return id
  }

  globalThis.cancelAnimationFrame = (id) => {
    waitingFrames.delete(id)
  }
})

afterAll(async () => {
  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

describe('a running review', () => {
  test('slows into a stop, stops just after its hit, and heads for the next once played on', () => {
    root = createRoot(document.createElement('div'))
    act(() => root.render(<Reviewing onRender={keep} />))
    act(() => latest.review.start())

    const intoFirstMs = playUntilPaused()

    expect(intoFirstMs).toContain(frameMs * 0.3)
    expect(latest.playback.timeMs).toBe(firstStopMs + holdMs)
    expect(latest.review.index).toBe(0)
    expect(latest.review.isStopped).toBe(true)

    act(() => latest.playback.play())
    playUntilPaused()

    expect(latest.review.index).toBe(1)
    expect(latest.playback.timeMs).toBe(secondStopMs + holdMs)
    expect(latest.review.isStopped).toBe(true)

    act(() => root.unmount())
  })
})

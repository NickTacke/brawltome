import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { PlayToOptions, PlayToResult, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { useReviewKeys } from '../src/components/match/viewer/use-review-keys'
import type { ViewerReviewMode } from '../src/components/match/viewer/use-viewer-review'
import { useViewerReview } from '../src/components/match/viewer/use-viewer-review'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const clock = { startStep: 0, stepMs: 16 }

type Asked = { step: number; options: PlayToOptions | undefined; settle: (result: PlayToResult) => void }

let asked: Asked[] = []
let seeks: number[] = []
let shownStep = 0
let review: ViewerReviewMode
let root: Root
let container: HTMLElement

const viewer: ReplayViewerHandle = {
  play: () => undefined,
  pause: () => undefined,
  toggle: () => undefined,
  seek: (step) => {
    seeks.push(step)
  },
  seekTime: () => undefined,
  stepBy: () => undefined,
  playTo: (step, options) =>
    new Promise<PlayToResult>((settle) => {
      asked.push({ step, options, settle })
    }),
  getStep: () => shownStep,
  getCanvas: () => null,
  drawStill: () => false,
  setClip: () => null,
  makeVideo: async () => new Blob(),
}

function keepReview(next: ViewerReviewMode): void {
  review = next
}

type HarnessProps = { onRender: typeof keepReview; handle: ReplayViewerHandle | null }

function Harness({ onRender, handle }: HarnessProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const mode = useViewerReview({ insights, selectedSlot: 1, viewer: handle, clock })

  useReviewKeys(frameRef, mode)
  onRender(mode)

  return (
    <div ref={frameRef}>
      <button type="button">Play</button>
      <input type="checkbox" aria-label="Hitboxes" />
      <canvas />
    </div>
  )
}

function lastAsked(): Asked {
  const last = asked.at(-1)

  if (!last) {
    throw new Error('no playTo asked for')
  }

  return last
}

async function settleLast(result: PlayToResult): Promise<void> {
  await act(async () => lastAsked().settle(result))
}

function show(handle: ReplayViewerHandle | null): void {
  act(() => root.render(<Harness onRender={keepReview} handle={handle} />))
}

function press(key: string, target: Element | null = container.querySelector('button')): void {
  act(() => {
    target?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

beforeEach(() => {
  asked = []
  seeks = []
  shownStep = 0
  act(() => root?.unmount())
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  show(viewer)
})

describe('a review on the viewer', () => {
  test('plays into the first stop ahead from a little before it, and explains it once there', async () => {
    act(() => review.switchMode(true))

    // the first key stop is at 5472 ms: from 1.5 s before, to 60 ms after, the last 450 ms slowed
    expect(lastAsked()).toMatchObject({ step: 346, options: { from: 248, slowMs: 450 } })
    expect(review.stop?.key).toBe('punish-2')
    expect(review.explained).toBeNull()

    await settleLast('arrived')

    expect(review.explained?.key).toBe('punish-2')
  })

  test('starts from the stop ahead of the clock, not the first one', () => {
    shownStep = 20_000 / 16
    act(() => review.switchMode(true))

    expect(review.stop?.key).toBe('punish-11')
  })

  test('play on a stop goes on to the next one without the run-up', async () => {
    act(() => review.switchMode(true))
    await settleLast('arrived')
    shownStep = 346
    act(() => review.onPlaying(true))

    expect(lastAsked()).toMatchObject({ step: Math.round((7792 + 60) / 16), options: { from: undefined } })
    expect(review.stop?.key).toBe('punish-3')
  })

  test('play after a pause on the way heads on for the same stop, without the run-up', async () => {
    act(() => review.switchMode(true))
    await settleLast('interrupted')
    shownStep = 300
    act(() => review.onPlaying(true))

    expect(review.stop?.key).toBe('punish-2')
    expect(lastAsked().options?.from).toBeUndefined()
  })

  test('a seek while it plays heads for the next stop from there', () => {
    act(() => review.switchMode(true))
    act(() => review.onPlaying(true))
    act(() => review.release(30_000))

    expect(review.stop?.key).toBe('punish-11')
    expect(lastAsked().options?.from).toBe(30_000 / 16)
  })

  test('leaving on the way to a stop ends the playTo where the replay is', async () => {
    act(() => review.switchMode(true))
    shownStep = 300
    act(() => review.switchMode(false))

    expect(seeks).toEqual([300])

    await settleLast('arrived')

    expect(review.explained).toBeNull()
  })

  test('a review turned on before the replay is ready starts once it is', () => {
    show(null)
    act(() => review.switchMode(true))

    expect(asked).toHaveLength(0)

    show(viewer)

    expect(review.stop?.key).toBe('punish-2')
  })

  test('the review keys work after a click on the stage, with nothing focused', async () => {
    act(() => review.switchMode(true))
    await settleLast('arrived')

    const canvas = container.querySelector('canvas')

    act(() => {
      canvas?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })

    press('r', document.body)

    expect(asked).toHaveLength(2)

    press('Escape', document.body)

    expect(review.isReview).toBe(false)
  })

  test('a seek by hand lets go of the stop, and an arrival after it changes nothing', async () => {
    act(() => review.switchMode(true))

    const first = lastAsked()

    act(() => review.release(30_000))

    expect(review.stop).toBeNull()

    await act(async () => first.settle('arrived'))

    expect(review.explained).toBeNull()

    // let go at 30 s, the last stop passed is the second, so back goes to it
    act(() => review.step(-1))

    expect(review.stop?.key).toBe('punish-4')
  })

  test('a stop the viewer was kept from reaching is let go', async () => {
    act(() => review.switchMode(true))
    await settleLast('interrupted')

    expect(review.stop).toBeNull()
    expect(review.explained).toBeNull()
  })

  test('a step back after a pause on the way to a stop goes to the stop before it', async () => {
    shownStep = 20_000 / 16
    act(() => review.switchMode(true))
    await settleLast('interrupted')
    act(() => review.step(-1))

    expect(review.stop?.key).not.toBe('punish-11')
    expect(review.index).toBeLessThan(3)
  })

  test('a pause on the way to the first stop leaves nothing to step back to', async () => {
    act(() => review.switchMode(true))
    await settleLast('interrupted')

    expect(review.canStepBack).toBe(false)
  })

  test("N on a checkbox in the replay is still the review's", async () => {
    act(() => review.switchMode(true))
    await settleLast('arrived')
    container.querySelector('input')?.focus()
    press('n', container.querySelector('input'))

    expect(review.stop?.key).toBe('punish-3')
  })

  test('a marker picked on the track heads for its stop', () => {
    act(() => review.switchMode(true))
    act(() => review.pickMarker('punish-12'))

    expect(review.stop?.key).toBe('punish-12')
    expect(lastAsked().step).toBe(Math.round((50_640 + 60) / 16))
  })

  test('N, P and R step between the stops, kept from the viewer, and Esc leaves', async () => {
    const reachedWindow: string[] = []
    const onWindow = (event: KeyboardEvent) => reachedWindow.push(event.key)

    window.addEventListener('keydown', onWindow)
    container.querySelector('button')?.focus()

    act(() => review.switchMode(true))
    await settleLast('arrived')
    press('n')

    expect(review.stop?.key).toBe('punish-3')

    await settleLast('arrived')
    press('p')

    expect(review.stop?.key).toBe('punish-2')

    press('r')

    expect(review.stop?.key).toBe('punish-2')
    expect(asked).toHaveLength(4)

    press('Escape')

    expect(review.isReview).toBe(false)

    press('n')

    expect(asked).toHaveLength(4)
    expect(reachedWindow).toEqual(['Escape', 'n'])

    window.removeEventListener('keydown', onWindow)
  })
})

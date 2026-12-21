import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { leadInMs } from '../src/components/match/review/use-review'
import { useViewerWatch } from '../src/components/match/viewer/use-viewer-watch'
import { useWatch, WatchProvider } from '../src/components/match/watch-moment'

const calls: string[] = []
let watch: ((timeMs: number) => void) | null = null
let root: Root

const viewer: ReplayViewerHandle = {
  play: () => {
    calls.push('play')
  },
  pause: () => undefined,
  toggle: () => undefined,
  seek: () => undefined,
  seekTime: (ms) => {
    calls.push(`seek ${ms}`)
  },
  stepBy: () => undefined,
  playTo: async () => 'arrived',
  getStep: () => 0,
  getCanvas: () => null,
}

function keepWatch(next: ((timeMs: number) => void) | null): void {
  watch = next
}

type ReplayProps = { handle: ReplayViewerHandle | null; onRender: typeof keepWatch }

function Replay({ handle, onRender }: ReplayProps) {
  const frameRef = useRef<HTMLDivElement | null>(null)

  useViewerWatch(frameRef, handle)
  onRender(useWatch())

  return <div ref={frameRef} />
}

function render(handle: ReplayViewerHandle | null): void {
  act(() =>
    root.render(
      <WatchProvider>
        <Replay handle={handle} onRender={keepWatch} />
      </WatchProvider>,
    ),
  )
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  HTMLElement.prototype.scrollIntoView = () => {
    calls.push('scroll')
  }
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('a watch button on the viewer', () => {
  test('scrolls at once and plays from a little before the moment once the replay is ready', () => {
    root = createRoot(document.createElement('div'))
    render(null)
    act(() => watch?.(20_000))

    expect(calls).toEqual(['scroll'])

    render(viewer)

    expect(calls).toEqual(['scroll', `seek ${20_000 - leadInMs}`, 'play'])

    render(viewer)

    expect(calls).toHaveLength(3)

    act(() => watch?.(20_000))

    expect(calls.slice(3)).toEqual(['scroll', `seek ${20_000 - leadInMs}`, 'play'])

    act(() => watch?.(1000))

    expect(calls.slice(6)).toEqual(['scroll', 'seek 0', 'play'])

    act(() => root.unmount())
  })

  test('a viewer mounted again does not replay a moment already watched', () => {
    calls.length = 0
    root = createRoot(document.createElement('div'))
    render(viewer)
    act(() => watch?.(30_000))
    render(null)
    render({ ...viewer })

    expect(calls).toEqual(['scroll', `seek ${30_000 - leadInMs}`, 'play'])

    act(() => root.unmount())
  })
})

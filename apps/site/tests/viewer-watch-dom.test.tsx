import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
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

type PlayFrom = (timeMs: number) => void

const playFrom: PlayFrom = (timeMs) => {
  calls.push(`play from ${timeMs}`)
}

function keepWatch(next: ((timeMs: number) => void) | null): void {
  watch = next
}

type ReplayProps = { play: PlayFrom | null; onRender: typeof keepWatch }

function Replay({ play, onRender }: ReplayProps) {
  const frameRef = useRef<HTMLDivElement | null>(null)

  useViewerWatch(frameRef, play)
  onRender(useWatch())

  return <div ref={frameRef} />
}

function render(play: PlayFrom | null): void {
  act(() =>
    root.render(
      <WatchProvider>
        <Replay play={play} onRender={keepWatch} />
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

    render(playFrom)

    expect(calls).toEqual(['scroll', `play from ${20_000 - leadInMs}`])

    render(playFrom)

    expect(calls).toHaveLength(2)

    act(() => watch?.(20_000))

    expect(calls.slice(2)).toEqual(['scroll', `play from ${20_000 - leadInMs}`])

    act(() => watch?.(1000))

    expect(calls.slice(4)).toEqual(['scroll', 'play from 0'])

    act(() => root.unmount())
  })

  test('a viewer mounted again does not replay a moment already watched', () => {
    calls.length = 0
    root = createRoot(document.createElement('div'))
    render(playFrom)
    act(() => watch?.(30_000))
    render(null)
    render((timeMs) => playFrom(timeMs))

    expect(calls).toEqual(['scroll', `play from ${30_000 - leadInMs}`])

    act(() => root.unmount())
  })
})

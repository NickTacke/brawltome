import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { leadInMs } from '../src/components/match/review/use-review'
import { useWatchRequests } from '../src/components/match/review/use-watch-requests'
import type { Playback } from '../src/components/match/stage/use-playback'
import { usePlayback } from '../src/components/match/stage/use-playback'
import { useWatch, WatchProvider } from '../src/components/match/watch-moment'

// another part of the page asking the replay to play from a moment, in a browser-like dom

const durationMs = 60_000

type Watched = { playback: Playback; watch: ((timeMs: number) => void) | null }

// the hooks' latest results, as the components last rendered them, and every seek made by hand
let latest: Watched
let root: Root
const seeks: number[] = []

function Replay({ onRender }: { onRender: (watched: Watched) => void }) {
  const frameRef = useRef<HTMLDivElement | null>(null)
  const playback = usePlayback(durationMs)

  function seekByHand(timeMs: number) {
    seeks.push(timeMs)
    playback.seek(timeMs)
  }

  useWatchRequests(frameRef, playback, seekByHand)
  onRender({ playback, watch: useWatch() })

  return <div ref={frameRef} />
}

function keep(watched: Watched): void {
  latest = watched
}

function render(): void {
  act(() =>
    root.render(
      <WatchProvider>
        <Replay onRender={keep} />
      </WatchProvider>,
    ),
  )
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  // the dom lays nothing out, so there is nothing to scroll to
  HTMLElement.prototype.scrollIntoView = () => undefined
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

describe('a request to watch a moment', () => {
  test('plays from a little before it once, and again for a second request of the same moment', () => {
    root = createRoot(document.createElement('div'))
    render()

    expect(seeks).toEqual([])

    act(() => latest.watch?.(20_000))

    expect(seeks).toEqual([20_000 - leadInMs])
    expect(latest.playback.isPlaying).toBe(true)

    act(() => latest.playback.pause())
    render()

    expect(seeks).toEqual([20_000 - leadInMs])

    act(() => latest.watch?.(20_000))

    expect(seeks).toEqual([20_000 - leadInMs, 20_000 - leadInMs])

    act(() => root.unmount())
  })
})

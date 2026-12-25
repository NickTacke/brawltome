import { beforeAll, describe, expect, test } from 'bun:test'
import { act, useRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { leadInMs } from '../src/components/match/review/use-review'
import { useWatchRequests } from '../src/components/match/review/use-watch-requests'
import type { Playback } from '../src/components/match/stage/use-playback'
import { usePlayback } from '../src/components/match/stage/use-playback'
import { useWatch, WatchProvider } from '../src/components/match/watch-moment'
import { installDom } from './dom'

const durationMs = 60_000

type Watched = { playback: Playback; watch: ((timeMs: number) => void) | null }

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

installDom()

beforeAll(() => {
  // the dom lays nothing out, so there is nothing to scroll to
  HTMLElement.prototype.scrollIntoView = () => undefined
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

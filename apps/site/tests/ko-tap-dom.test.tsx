import { beforeEach, describe, expect, test } from 'bun:test'
import type { ReplayClip } from '@brawltome/replay-viewer'
import { act } from 'react'
import type { Clip } from '../src/components/match/page/clips/clip'
import { ClipMarksContext } from '../src/components/match/page/clips/clip-marks'
import { readMatchStory } from '../src/components/match/page/match-story'
import { MatchTimeline } from '../src/components/match/page/timeline/MatchTimeline'
import { createStore, createTimeStore } from '../src/components/match/viewer/time-store'
import { installDomRoot } from './dom'
import { readInsights } from './match-fixtures'

const story = readMatchStory(readInsights('duel-a'))
const widthPx = 390
const calls: string[] = []
const page = installDomRoot()

const marks = {
  control: { enter: () => {}, leave: () => {}, close: () => {}, scrolled: () => {} },
  play: (clips: Clip[], index: number, mark: HTMLElement, isByKey: boolean) =>
    calls.push(
      `play face ${faces().indexOf(mark as HTMLButtonElement)}, ${clips[index]?.key}${isByKey ? ' by key' : ''}`,
    ),
  current: () => null,
}

function faces(): HTMLButtonElement[] {
  return [...page.container.querySelectorAll('button')]
}

function layOut(element: Element, left: number, width: number): void {
  element.getBoundingClientRect = () =>
    ({ left, width, right: left + width, top: 0, bottom: 28, height: 28 }) as DOMRect
}

function mount(hasReplay = true): void {
  act(() =>
    page.root.render(
      <ClipMarksContext value={hasReplay ? marks : null}>
        <MatchTimeline
          story={story}
          replay={null}
          time={createTimeStore()}
          picked={createStore<ReplayClip | null>(null)}
          clipStartMs={() => null}
          found={null}
          onSeek={(timeMs) => calls.push(`seek ${Math.round((timeMs / story.durationMs) * widthPx)}`)}
        />
      </ClipMarksContext>,
    ),
  )

  const track = line().firstElementChild

  if (!track) {
    throw new Error('the seek line has no track')
  }

  // the dom lays nothing out: the line is a phone wide, with the first two faces side by side at 100 and 118 px
  layOut(track, 0, widthPx)
  faces().forEach((face, index) => layOut(face, 91 + index * 18, 18))
}

function line(): Element {
  const slider = page.container.querySelector('[role=slider]')

  if (!slider) {
    throw new Error('the timeline has no seek line')
  }

  return slider
}

function touch(type: string, clientX: number, pointerType = 'touch', pointerId = 1): void {
  act(() => {
    line().dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId, button: 0, pointerType, clientX }))
  })
}

beforeEach(() => {
  calls.length = 0
})

describe('a finger on the seek line', () => {
  test('plays the KO whose face it taps, and not the spot the face stands at', () => {
    mount()
    touch('pointerdown', 101)
    touch('pointerup', 101)

    expect(calls).toHaveLength(1)
    expect(calls[0]).toStartWith('play face 0')
    expect(calls[0]).not.toContain('by key')
  })

  test('plays the nearest of two faces it can have meant', () => {
    mount()
    touch('pointerdown', 111)
    touch('pointermove', 113)
    touch('pointerup', 113)

    expect(calls).toHaveLength(1)
    expect(calls[0]).toStartWith('play face 1')
  })

  test('goes to the spot it taps away from the faces', () => {
    mount()
    touch('pointerdown', 40)
    touch('pointerup', 40)

    expect(calls).toEqual(['seek 40'])
  })

  test('moves through the match when it drags on from a face', () => {
    mount()
    touch('pointerdown', 100)
    touch('pointermove', 80)
    touch('pointermove', 60)
    touch('pointerup', 60)

    expect(calls).toEqual(['seek 80', 'seek 60'])
  })

  test('plays nothing when the browser takes the touch over', () => {
    mount()
    touch('pointerdown', 100)
    touch('pointercancel', 100)
    touch('pointerup', 100)

    expect(calls).toEqual([])
  })

  test('is the only one that counts while it is down', () => {
    mount()
    touch('pointerdown', 300)
    touch('pointerdown', 100, 'touch', 2)
    touch('pointermove', 105, 'touch', 2)
    touch('pointerup', 105, 'touch', 2)
    touch('pointermove', 250)
    touch('pointerup', 250)

    expect(calls).toEqual(['seek 300', 'seek 250'])
  })

  test('still taps its face after a second finger touched the line', () => {
    mount()
    touch('pointerdown', 100)
    touch('pointerdown', 300, 'touch', 2)
    touch('pointerup', 300, 'touch', 2)
    touch('pointermove', 102)
    touch('pointerup', 102)

    expect(calls).toHaveLength(1)
    expect(calls[0]).toStartWith('play face 0')
  })

  test('goes to the spot while no KO can be played yet', () => {
    mount(false)
    touch('pointerdown', 100)
    touch('pointerup', 100)

    expect(calls).toEqual(['seek 100'])
  })
})

test('a mouse on the line goes to its spot, also beside a face', () => {
  mount()
  touch('pointerdown', 104, 'mouse')
  touch('pointerup', 104, 'mouse')

  expect(calls).toEqual(['seek 104'])
})

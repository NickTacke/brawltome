import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { SummaryPlayer } from '@brawltome/contracts'
import type { ReplayClip, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Clip } from '../src/components/match/page/clips/clip'
import type { StoryKo, StoryMoment } from '../src/components/match/page/match-story'
import { progressAt } from '../src/components/match/page/moments/moment-progress'
import type { MomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useMomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useStepKeys } from '../src/components/match/page/moments/use-step-keys'
import { byPlayer } from '../src/components/match/page/search/match-options'
import { createStore } from '../src/components/match/viewer/time-store'

// a step is 10 ms here, so a time in ms is ten times its step
const clock = { startStep: 0, stepMs: 10 }

function momentOf(index: number, attacker: number, ko: StoryKo | null = null): StoryMoment {
  const startMs = 10_000 * (index + 1)
  const hit = { code: 'nAir', weapon: 'Sword', damage: 5, offsetMs: 0, isTrue: false }

  return {
    index,
    key: `punish-${index}`,
    startMs,
    endMs: startMs + 500,
    attacker,
    victim: 3 - attacker,
    damage: 5,
    hits: [hit, { ...hit, offsetMs: 500 }],
    ko,
    lead: null,
  }
}

function clipFrom(attacker: number, startMs: number): Clip {
  return { key: '', startMs, endMs: startMs + 500, slots: [1, 2], attacker, hits: [], damage: 5, ko: null }
}

// only their place in the match counts here
const first = { slot: 1, name: 'Ada' } as SummaryPlayer
const moments = [momentOf(0, 1), momentOf(1, 2), momentOf(2, 1, {} as StoryKo)]
const calls: string[] = []
const picked = createStore<ReplayClip | null>(null)
// where the clock is, and the step of the last render, which is all the real handle's getStep knows
let step = 0
let shownStep = 0
const endStep = 4000

function moveTo(to: number): void {
  step = to
  drive.onStep(to)
}

const viewer = {
  play: () => {
    calls.push('play')
    drive.onPlaying(true)
  },
  pause: () => {
    calls.push('pause')
    drive.onPlaying(false)
  },
  toggle: () => {
    calls.push('toggle')

    if (step >= endStep) {
      moveTo(0)
    }

    drive.onPlaying(true)
  },
  seek: (to: number) => {
    calls.push(`seek ${to}`)
    moveTo(to)
  },
  playTo: (to: number, options?: { from?: number }) => {
    calls.push(`play to ${to} from ${options?.from ?? 'here'}`)
    moveTo(options?.from ?? step)
    drive.onPlaying(true)

    return new Promise(() => {})
  },
  getStep: () => shownStep,
  setClip: (clip: ReplayClip) => {
    calls.push(`clip ${clip.fromStep} to ${clip.toStep}`)
    // the page hears of it once the viewer has drawn it
    queueMicrotask(() => picked.set(clip))

    return clip
  },
} as unknown as ReplayViewerHandle

// the clock gets to a step by playing
function playOnTo(to: number): void {
  act(() => moveTo(to))
  shownStep = to
}

// the replay halts where it was headed for
function haltAt(to: number): void {
  playOnTo(to)
  act(() => drive.onPlaying(false))
}

let root: Root
let drive: MomentDrive
let isSeen = true

function keepDrive(next: MomentDrive): void {
  drive = next
}

type PageProps = {
  handle: ReplayViewerHandle | null
  of: StoryMoment[]
  openAtMs: number | null
  onDrive: typeof keepDrive
}

function Page({ handle, of, openAtMs, onDrive }: PageProps) {
  const own = useMomentDrive({ viewer: handle, clock, moments: of, picked, openAtMs })

  useStepKeys({ ...own, search: () => calls.push('search'), leave: () => calls.push('leave') }, () => isSeen)
  onDrive(own)

  return null
}

function open(handle: ReplayViewerHandle | null = viewer, of = moments, openAtMs: number | null = null): void {
  act(() => root.render(<Page handle={handle} of={of} openAtMs={openAtMs} onDrive={keepDrive} />))
}

function press(key: string): void {
  act(() => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  })
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
})

beforeEach(() => {
  calls.length = 0
  step = 0
  shownStep = 0
  isSeen = true
  picked.set(null)
  root = createRoot(document.createElement('div'))
})

afterEach(() => act(() => root.unmount()))

describe('playing the match moment by moment', () => {
  test('a click plays the match on from a little before the opening, with nothing said over it', () => {
    open()
    act(() => drive.goTo(moments[1]))

    expect(calls).toEqual(['seek 1850', 'play'])
    expect(drive).toMatchObject({ target: 1, stop: null, watched: null, opened: 1, hasStarted: true })

    playOnTo(2100)
    act(() => drive.onPlaying(false))
    act(() => drive.onPlaying(true))
    expect(calls).toHaveLength(2)
  })

  test('a stop of the review plays from a little before its first hit, and halts on it', () => {
    open()
    act(() => drive.goTo(moments[1], 'review'))

    expect(calls).toEqual(['play to 2006 from 1850'])
    expect(drive.target).toBe(1)
    expect(drive.hasStarted).toBe(true)

    playOnTo(2000)
    expect(drive.target).toBeNull()

    // playing on from its hit plays the rest of the string and halts after it
    haltAt(2006)
    expect(drive.stop).toBe(1)
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 2100 from here')
    haltAt(2100)
    expect(drive.opened).toBe(1)

    // from there nothing stops the match any more
    act(() => drive.onPlaying(true))
    expect(calls).toHaveLength(2)
    expect(drive).toMatchObject({ stop: null, opened: 1 })
  })

  test('a moment of one hit has nothing left to play, so the match goes on after it', () => {
    // the last touch of a move that hits more than once comes well after the first
    const single = { ...moments[1], hits: moments[1].hits.slice(0, 1) }

    open(viewer, [moments[0], single])
    act(() => drive.goTo(single, 'review'))
    haltAt(2006)
    act(() => drive.onPlaying(true))

    expect(calls).toHaveLength(1)
    expect(drive).toMatchObject({ stop: null, opened: 1 })
  })

  test('a single hit that took the stock still plays on to the KO first', () => {
    const killing = { ...moments[2], hits: moments[2].hits.slice(0, 1) }

    open(viewer, [moments[0], moments[1], killing])
    act(() => drive.goTo(killing, 'review'))
    haltAt(3006)
    act(() => drive.onPlaying(true))

    expect(calls.at(-1)).toBe('play to 3100 from here')
  })

  test('a link to a moment opens the replay there once, halted, with the list on it', () => {
    open(null, moments, 20_060)
    expect(calls).toEqual([])

    open(viewer, moments, 20_060)
    expect(calls).toEqual(['seek 2006'])
    expect(drive).toMatchObject({ hasStarted: true, opened: 1, stop: null })

    // the viewer drawing again never takes the reader back
    act(() => drive.seekTo(5000))
    open({ ...viewer }, moments, 20_060)
    expect(calls).toEqual(['seek 2006', 'seek 500'])
  })

  test('a link has the moment that begins on the frame it opens on, though its time is rounded to just before', () => {
    const next = { ...moments[1], startMs: 20_010 }

    open(viewer, [moments[0], next], 20_006)

    expect(calls).toEqual(['seek 2001'])
    expect(drive).toMatchObject({ opened: 1, placed: 1 })
  })

  test('a review that was closed goes on from the opening it halted on, until the clock is moved', () => {
    const close = [moments[0], moments[1], { ...moments[2], startMs: 20_030, ko: null }]

    open(viewer, close)
    act(() => drive.goTo(close[2], 'review'))
    haltAt(2003)
    act(() => drive.leave('review'))
    act(() => drive.onPlaying(true))

    expect(drive).toMatchObject({ stop: null, opened: null })
    expect(progressAt(close, 20_030, drive).index).toBe(2)

    act(() => drive.seekTo(5000))
    expect(drive.placed).toBeNull()
  })

  test('a pause on the way to a hit keeps the halt, and a seek gives it up', () => {
    open()
    act(() => drive.goTo(moments[1], 'review'))
    haltAt(1950)
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 2006 from here')

    act(() => drive.seekTo(12_000))
    act(() => drive.onPlaying(false))
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('seek 1200')
    expect(drive.stop).toBeNull()
  })

  test('a filter leaves its own moments to step through', () => {
    open()
    act(() => drive.setPicks([byPlayer(first)]))
    playOnTo(1500)
    act(() => drive.step(1))

    expect(drive.shown.map(({ index }) => index)).toEqual([0, 2])
    expect(drive.target).toBe(2)
  })

  test('P begins an opening again once it is well past its hit, and goes back until then', () => {
    open()
    act(() => drive.goTo(moments[1]))
    playOnTo(2150)
    press('p')
    expect(calls.at(-2)).toBe('seek 1850')

    playOnTo(2006)
    press('p')
    expect(calls.at(-2)).toBe('seek 850')
  })

  test("a mark's clip plays from its own start, and the list goes along when it holds it", () => {
    open()
    act(() => drive.setPicks([byPlayer(first)]))
    act(() => drive.playClip(clipFrom(2, 20_030), 'set'))

    expect(calls.at(-1)).toBe('play to 2009 from 1853')
    expect(drive.target).toBe(1)
    expect(drive.shown).toHaveLength(3)

    act(() => drive.playClip(clipFrom(2, 24_000), 'set'))
    expect(calls.at(-1)).toBe('play to 2406 from 2250')
    expect(drive.target).toBeNull()

    // it is watched again although the list doesn't hold it
    haltAt(2406)
    press('r')
    expect(calls.at(-1)).toBe('play to 2406 from 2250')
  })

  test('what is watched is the last thing asked for, until the clock is moved by hand', () => {
    open()
    expect(drive.watched).toBeNull()

    act(() => drive.goTo(moments[1], 'review'))
    expect(drive.watched).toBe('review')

    act(() => drive.playClip(clipFrom(1, 10_000), 'set'))
    expect(drive.watched).toBe('set')

    act(() => drive.seekTo(2_000))
    expect(drive.watched).toBeNull()

    act(() => drive.goTo(moments[1], 'review'))
    act(() => drive.leave('set'))
    expect(drive.watched).toBe('review')
    act(() => drive.goTo(moments[0]))
    expect(drive.watched).toBeNull()
  })

  test('R after a close plays the opening the replay is at, and no longer what was closed', () => {
    open()
    act(() => drive.goTo(moments[1], 'review'))
    haltAt(2006)
    act(() => drive.leave('review'))
    press('r')

    expect(drive).toMatchObject({ watched: null, opened: 1 })
  })

  test('N, P and R step through it, and Space plays, while the replay can be seen', () => {
    open()
    press('n')
    press('n')
    press('p')
    press('r')
    expect(calls.filter((call) => call !== 'play')).toEqual(['seek 850', 'seek 1850', 'seek 850', 'seek 850'])

    press(' ')
    expect(calls.at(-1)).toBe('toggle')

    press('/')
    expect(calls.at(-1)).toBe('search')

    press('Escape')
    expect(calls.at(-1)).toBe('leave')

    calls.length = 0
    isSeen = false
    press('n')
    expect(calls).toEqual([])
  })

  test('does nothing before the replay is there', () => {
    open(null)
    act(() => drive.goTo(moments[0]))
    act(() => drive.seekTo(5000))

    expect(calls).toEqual([])
    expect(drive.hasStarted).toBe(false)
    expect(drive.target).toBeNull()
  })

  test('N steps from the moment it halted on, not past one that began meanwhile', () => {
    const [first, second] = [momentOf(0, 1), momentOf(1, 2)]
    const overlapping = { ...second, startMs: first.startMs + 40, endMs: first.endMs + 100 }

    open(viewer, [first, overlapping, momentOf(2, 1)])
    act(() => drive.goTo(first, 'review'))
    haltAt(1006)
    expect(drive.stop).toBe(0)

    press('n')
    expect(drive.target).toBe(1)
  })

  test('a review halts on the first hit, whatever the list is narrowed to', () => {
    const [nAir] = moments[1].hits
    const string = { ...moments[1], hits: [nAir, { ...nAir, code: 'dAir', offsetMs: 300 }] }
    const isHit = ({ code }: typeof nAir) => code === 'dAir'

    open(viewer, [moments[0], string])
    act(() => drive.setPicks([{ group: 'move', key: 'dAir', label: 'dAir', words: [], isMatch: () => true, isHit }]))
    act(() => drive.goTo(string, 'review'))

    expect(calls.at(-1)).toBe('play to 2006 from 1850')
  })

  test('R plays the opening that was asked for again after a pause, though another began meanwhile', () => {
    const [asked, second] = [momentOf(1, 1), momentOf(2, 2)]

    open(viewer, [moments[0], asked, { ...second, startMs: asked.startMs + 40, endMs: asked.endMs + 100 }])
    act(() => drive.goTo(asked))
    playOnTo(2010)
    act(() => drive.onPlaying(false))
    act(() => drive.onPlaying(true))
    press('r')

    expect(drive).toMatchObject({ target: 1, opened: 1 })
  })

  test('N and P step from the opening that was asked for while it plays, though another began meanwhile', () => {
    const [asked, second] = [momentOf(1, 1), momentOf(2, 2)]
    const meanwhile = { ...second, startMs: asked.startMs + 40, endMs: asked.endMs + 100 }

    open(viewer, [moments[0], asked, meanwhile])
    act(() => drive.goTo(asked))
    playOnTo(2010)
    press('p')
    expect(drive.target).toBe(0)

    act(() => drive.goTo(asked))
    playOnTo(2010)
    press('n')
    expect(drive.target).toBe(2)
  })

  test('R after a clip was picked plays what was asked for meanwhile, unless the clip was moved', async () => {
    open()
    act(() => drive.goTo(moments[0]))
    picked.set({ fromStep: 100, toStep: 600 })
    act(() => drive.goTo(moments[1]))
    await act(async () => {})
    press('r')
    await act(async () => {})
    expect(drive).toMatchObject({ watched: null, opened: 1 })

    act(() => drive.seekTo(5_000))
    await act(async () => {})
    expect(drive).toMatchObject({ watched: null, opened: null })
  })

  test('a moment or a time picked while a clip is being saved becomes the clip', async () => {
    open()
    picked.set({ fromStep: 100, toStep: 600 })
    act(() => drive.goTo(moments[1]))

    // three seconds before its first hit and two after its last, and it plays as a clip does, with no halt
    expect(calls).toEqual(['clip 1700 to 2250', 'seek 1700', 'play'])
    expect(drive.stop).toBeNull()
    await act(async () => {})
    expect(drive.target).toBe(1)
    expect(drive.clipStartMs()).toBe(17_000)

    calls.length = 0
    await act(async () => drive.seekTo(5000))
    expect(calls).toEqual(['clip 500 to 1050', 'seek 500'])
    // the list no longer stays on the moment
    expect(drive.target).toBeNull()
  })

  test('N goes on from the moment the clip was made of, until the clip is dragged or over', async () => {
    open()
    picked.set({ fromStep: 100, toStep: 600 })
    press('n')
    await act(async () => {})
    expect(drive.target).toBe(0)

    // the clip starts before its moment, and is past it a while later
    playOnTo(1040)
    press('n')
    await act(async () => {})
    expect(drive.target).toBe(1)

    act(() => picked.set({ fromStep: 1710, toStep: 2250 }))
    expect(drive.target).toBeNull()

    press('n')
    await act(async () => {})
    act(() => picked.set(null))
    expect(drive.target).toBeNull()
  })
})

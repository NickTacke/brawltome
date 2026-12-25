import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { ReplayClip, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Clip } from '../src/components/match/page/clips/clip'
import type { StoryKo, StoryMoment } from '../src/components/match/page/match-story'
import type { MomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useMomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useStepKeys } from '../src/components/match/page/moments/use-step-keys'
import { createStore } from '../src/components/match/viewer/time-store'

// a step is 10 ms here, so a time in ms is ten times its step
const clock = { startStep: 0, stepMs: 10 }

function momentOf(index: number, attacker: number, ko: StoryKo | null = null): StoryMoment {
  const startMs = 10_000 * (index + 1)
  const hits = [{ code: 'nair', weapon: 'Sword', damage: 5, offsetMs: 0, isTrue: false }]

  return {
    index,
    key: `punish-${index}`,
    startMs,
    endMs: startMs + 500,
    attacker,
    victim: 3 - attacker,
    damage: 5,
    hits,
    ko,
    lead: null,
  }
}

function clipFrom(attacker: number, startMs: number): Clip {
  return { key: '', startMs, endMs: startMs + 500, slots: [1, 2], attacker, hits: [], damage: 5, ko: null }
}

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

type PageProps = { handle: ReplayViewerHandle | null; of: StoryMoment[]; onDrive: typeof keepDrive }

function Page({ handle, of, onDrive }: PageProps) {
  const own = useMomentDrive({ viewer: handle, clock, moments: of, picked })

  useStepKeys(own, () => isSeen)
  onDrive(own)

  return null
}

function open(handle: ReplayViewerHandle | null = viewer, of = moments): void {
  act(() => root.render(<Page handle={handle} of={of} onDrive={keepDrive} />))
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
  test('a click plays a moment from a little before its first hit, and halts on it', () => {
    open()
    act(() => drive.goTo(moments[1]))

    expect(calls).toEqual(['play to 2006 from 1850'])
    expect(drive.target).toBe(1)
    expect(drive.hasStarted).toBe(true)

    playOnTo(2000)
    expect(drive.target).toBeNull()

    // the reader plays on from there, and nothing stops the match any more
    haltAt(2006)
    expect(drive.stop).toBe(1)
    act(() => drive.onPlaying(true))
    expect(calls).toHaveLength(1)
    expect(drive.stop).toBeNull()
  })

  test('a pause on the way to a hit keeps the halt, and a seek gives it up', () => {
    open()
    act(() => drive.goTo(moments[1]))
    haltAt(1950)
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 2006 from here')

    act(() => drive.seekTo(12_000))
    act(() => drive.onPlaying(false))
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('seek 1200')
    expect(drive.stop).toBeNull()
  })

  test('with stops on it halts as the first hit lands', () => {
    open()
    act(() => drive.switchStopping())
    expect(calls).toEqual(['play to 1006 from 850'])

    // the reader plays on from the stop
    haltAt(1006)
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 2006 from here')
  })

  test('turning the stops off lets the replay play on', () => {
    open()
    act(() => drive.switchStopping())
    playOnTo(900)
    act(() => drive.switchStopping())

    expect(calls.at(-1)).toBe('seek 900')
  })

  test('a filter leaves its own moments to step through', () => {
    open()
    act(() => drive.setFilter({ slot: 1, isKosOnly: false }))
    playOnTo(1500)
    act(() => drive.step(1))

    expect(drive.shown.map(({ index }) => index)).toEqual([0, 2])
    expect(drive.target).toBe(2)
  })

  test("a mark's clip plays from its own start, and the list goes along when it holds it", () => {
    open()
    act(() => drive.setFilter({ slot: 1, isKosOnly: false }))
    act(() => drive.playClip(clipFrom(2, 20_030)))

    expect(calls.at(-1)).toBe('play to 2009 from 1853')
    expect(drive.target).toBe(1)
    expect(drive.shown).toHaveLength(3)

    act(() => drive.playClip(clipFrom(2, 24_000)))
    expect(calls.at(-1)).toBe('play to 2406 from 2250')
    expect(drive.target).toBeNull()

    // it is watched again although the list doesn't hold it
    haltAt(2406)
    press('r')
    expect(calls.at(-1)).toBe('play to 2406 from 2250')
  })

  test('N, P and R step through it, and Space plays, while the replay can be seen', () => {
    open()
    press('n')
    press('n')
    press('p')
    press('r')
    expect(calls.map((call) => call.split(' from ')[1])).toEqual(['850', '1850', '850', '850'])

    press(' ')
    expect(calls.at(-1)).toBe('toggle')

    calls.length = 0
    isSeen = false
    press('n')
    expect(calls).toEqual([])
  })

  test('does nothing before the replay is there', () => {
    open(null)
    act(() => drive.goTo(moments[0]))
    act(() => drive.seekTo(5000))
    act(() => drive.switchStopping())

    expect(calls).toEqual([])
    expect(drive.hasStarted).toBe(false)
    expect(drive.target).toBeNull()
  })

  test('with stops on, a seek while playing heads for the stop after the new place', () => {
    open()
    act(() => drive.switchStopping())
    playOnTo(950)
    act(() => drive.seekTo(15_000))

    expect(calls.slice(-2)).toEqual(['seek 1500', 'play to 2006 from here'])
    expect(step).toBe(1500)
  })

  test("with stops on, the viewer's own keys keep them: Home, End and play at the end", () => {
    open()
    act(() => drive.switchStopping())
    playOnTo(950)

    // the End key, while it plays: nothing is left to stop at
    act(() => {
      moveTo(endStep)
      drive.onSeek()
    })

    expect(calls).toHaveLength(1)
    act(() => drive.onPlaying(false))
    shownStep = endStep

    // the space bar at the end starts again
    press(' ')
    expect(calls.at(-1)).toBe('play to 1006 from here')

    playOnTo(3500)
    calls.length = 0

    act(() => {
      moveTo(0)
      drive.onSeek()
    })

    expect(calls).toEqual(['play to 1006 from here'])
    expect(step).toBe(0)
  })

  test('with stops on it halts for a moment that begins inside an earlier one', () => {
    const long = { ...momentOf(0, 1), endMs: 12_000 }
    const inside = { ...momentOf(1, 2), startMs: 10_200, endMs: 10_700 }

    open(viewer, [long, inside, momentOf(2, 1)])
    act(() => drive.switchStopping())
    act(() => drive.seekTo(9000))
    expect(calls.at(-1)).toBe('play to 1006 from here')

    haltAt(1006)
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 1026 from here')
  })

  test('N steps from the moment it halted on, not past one that began meanwhile', () => {
    const [first, second] = [momentOf(0, 1), momentOf(1, 2)]
    const overlapping = { ...second, startMs: first.startMs + 40, endMs: first.endMs + 100 }

    open(viewer, [first, overlapping, momentOf(2, 1)])
    act(() => drive.switchStopping())
    haltAt(1006)
    expect(drive.stop).toBe(0)

    press('n')
    expect(drive.target).toBe(1)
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

  test('turning the stops on leaves a clip that is being picked alone, and it plays on', () => {
    open()
    picked.set({ fromStep: 900, toStep: 1200 })
    act(() => drive.switchStopping())
    act(() => drive.onPlaying(true))

    expect(calls).toEqual([])
  })
})

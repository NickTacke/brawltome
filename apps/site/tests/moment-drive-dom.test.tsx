import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Clip } from '../src/components/match/page/clips/clip'
import type { StoryKo, StoryMoment } from '../src/components/match/page/match-story'
import type { MomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useMomentDrive } from '../src/components/match/page/moments/use-moment-drive'
import { useStepKeys } from '../src/components/match/page/moments/use-step-keys'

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
  return { key: '', startMs, endMs: startMs + 500, slots: [1, 2], attacker, hits: [], damage: 5, ko: null, label: null }
}

const moments = [momentOf(0, 1), momentOf(1, 2), momentOf(2, 1, {} as StoryKo)]
const calls: string[] = []
let step = 0

const viewer = {
  play: () => calls.push('play'),
  pause: () => calls.push('pause'),
  seek: (to: number) => {
    step = to
    calls.push(`seek ${to}`)
  },
  playTo: (to: number, options?: { from?: number }) => {
    calls.push(`play to ${to} from ${options?.from ?? 'here'}`)

    return new Promise(() => {})
  },
  getStep: () => step,
} as unknown as ReplayViewerHandle

let root: Root
let drive: MomentDrive
let isSeen = true

function keepDrive(next: MomentDrive): void {
  drive = next
}

function Page({ handle, onDrive }: { handle: ReplayViewerHandle | null; onDrive: typeof keepDrive }) {
  const own = useMomentDrive({ viewer: handle, clock, moments })

  useStepKeys(own, () => isSeen)
  onDrive(own)

  return null
}

function open(handle: ReplayViewerHandle | null = viewer): void {
  act(() => root.render(<Page handle={handle} onDrive={keepDrive} />))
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
  isSeen = true
  root = createRoot(document.createElement('div'))
})

afterEach(() => act(() => root.unmount()))

describe('playing the match moment by moment', () => {
  test('a click plays a moment from a little before its first hit, and on', () => {
    open()
    act(() => drive.goTo(moments[1]))

    expect(calls).toEqual(['play', 'seek 1890'])
    expect(drive.target).toBe(1)
    expect(drive.hasStarted).toBe(true)

    act(() => drive.onTime(20_000))
    expect(drive.target).toBeNull()
  })

  test('with stops on it halts once the last hit has been seen', () => {
    open()
    act(() => drive.switchStopping())
    expect(calls).toEqual(['play to 1095 from 890'])

    // the reader plays on from the stop
    step = 1095
    act(() => drive.onPlaying(false))
    act(() => drive.onPlaying(true))
    expect(calls.at(-1)).toBe('play to 2095 from here')
  })

  test('turning the stops off lets the replay play on', () => {
    open()
    act(() => drive.switchStopping())
    step = 900
    act(() => drive.switchStopping())

    expect(calls.at(-1)).toBe('seek 900')
  })

  test('a filter leaves its own moments to step through', () => {
    open()
    act(() => drive.setFilter({ slot: 1, isKosOnly: false }))
    step = 1500
    act(() => drive.step(1))

    expect(drive.shown.map(({ index }) => index)).toEqual([0, 2])
    expect(drive.target).toBe(2)
  })

  test("a mark's clip plays from its own start, and the list goes along when it holds it", () => {
    open()
    act(() => drive.setFilter({ slot: 1, isKosOnly: false }))
    act(() => drive.playClip(clipFrom(2, 20_030)))

    expect(calls.at(-1)).toBe('seek 1893')
    expect(drive.target).toBe(1)
    expect(drive.shown).toHaveLength(3)

    act(() => drive.playClip(clipFrom(2, 24_000)))
    expect(calls.at(-1)).toBe('seek 2290')
    expect(drive.target).toBeNull()
  })

  test('N, P and R step through it, and Space plays, while the replay can be seen', () => {
    open()
    press('n')
    press('n')
    press('p')
    press('r')
    expect(calls.filter((call) => call.startsWith('seek'))).toEqual(['seek 890', 'seek 1890', 'seek 890', 'seek 890'])

    press(' ')
    expect(calls.at(-1)).toBe('play')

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
  })
})

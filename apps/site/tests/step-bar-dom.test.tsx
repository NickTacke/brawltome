import { beforeEach, describe, expect, test } from 'bun:test'
import { act } from 'react'
import { StageCall } from '../src/components/match/page/steps/StageCall'
import { StageSteps } from '../src/components/match/page/steps/StageSteps'
import { StepBar } from '../src/components/match/page/steps/StepBar'
import type { StepRun } from '../src/components/match/page/steps/step-run'
import { leaveFullscreen } from '../src/components/match/page/steps/use-fullscreen-stage'
import type { TimeStore } from '../src/components/match/viewer/time-store'
import { createTimeStore } from '../src/components/match/viewer/time-store'
import { installDomRoot } from './dom'

const pressed: string[] = []
const say = (what: string) => () => pressed.push(what)
const hit = { weapon: 'Sword', damage: 12, isTrue: false }

// a string of two hits that took the stock a second later
const run = {
  title: 'Stock 2',
  place: { index: 0, count: 3 },
  called: {
    startMs: 1000,
    endMs: 3000,
    attacker: 1,
    victim: 2,
    lead: null,
    hits: [
      { ...hit, code: 'sLight', offsetMs: 0 },
      { ...hit, code: 'sAir', offsetMs: 500 },
    ],
    damage: 24,
    ko: { damage: 180 },
  },
  onward: { label: 'Next', keyName: 'N', go: say('next') },
  again: say('again'),
  previous: { isOn: false, go: say('previous') },
  leave: { label: 'Close', go: say('close') },
} as unknown as StepRun

const page = installDomRoot()
let time: TimeStore = createTimeStore()

beforeEach(() => {
  pressed.length = 0
  time = createTimeStore()
})

const labels = () => [...page.container.querySelectorAll('button')].map(({ textContent }) => textContent)

const press = (label: string) =>
  act(async () => {
    ;[...page.container.querySelectorAll('button')].find(({ textContent }) => textContent?.startsWith(label))?.click()
  })

const playTo = (timeMs: number) => act(async () => time.set(timeMs))

// the test's browser has no fullscreen of its own
const fillScreenWith = (element: Element | null) =>
  act(async () => {
    Object.defineProperty(document, 'fullscreenElement', { value: element, configurable: true })
    document.dispatchEvent(new Event('fullscreenchange'))
  })

type Shown = { isHalted?: boolean; isOnTheWay?: boolean }

function showBar({ isHalted = true, isOnTheWay = false }: Shown = {}, of: StepRun | null = run): Promise<void> {
  const playing = { players: [], time, isOnTheWay, isHalted, onPlay: say('play') }
  const advance = { label: 'Start review', keyName: null, go: say('start') }
  const start = { said: '7 moments', advance }

  return act(async () => page.root.render(<StepBar run={of} start={start} {...playing} />))
}

describe('the way through a set of moments', () => {
  test('offers the rest of a string from the hit it halts on, then the KO, then only to watch it again', async () => {
    await showBar()
    await playTo(1000)
    expect(labels()).toEqual(['Close', 'Previous', 'Play string', 'Next'])

    await press('Play string')
    expect(pressed).toEqual(['play'])

    await playTo(1500)
    expect(labels()).toContain('Play KO')

    await playTo(3000)
    await press('Again')
    expect(pressed).toEqual(['play', 'again'])
  })

  test('offers nothing to play while the replay runs or is on its way to the moment', async () => {
    await showBar({ isHalted: false })
    await playTo(1000)
    expect(labels()).toContain('Again')

    await showBar({ isOnTheWay: true })
    expect(labels()).toContain('Again')
  })

  test('goes on and out, and nowhere back from the first moment', async () => {
    await showBar()
    await press('Previous')
    await press('Next')
    await press('Close')

    expect(pressed).toEqual(['next', 'close'])
  })

  test('is started from the foot of a phone', async () => {
    await showBar({}, null)
    expect(page.container.textContent).toContain('7 moments')

    await press('Start review')
    expect(pressed).toEqual(['start'])
  })

  test('says the same over the picture, with the key that does it', async () => {
    const playing = { players: [], time, isOnTheWay: false, isHalted: true, onPlay: say('play') }

    await act(async () => page.root.render(<StageCall run={run} isFullscreen={false} {...playing} />))
    await playTo(1000)

    expect(page.container.textContent).toContain('Stock 21/3')
    expect(labels()).toEqual(['PreviousP', 'Play stringSpace', 'NextN', 'CloseEsc'])
  })

  test('moves into the viewer in fullscreen, where the review can be started too', async () => {
    const advance = { label: 'Start review', keyName: null, go: say('start') }
    const start = { said: '7 moments', advance }
    const playing = { players: [], time, isOnTheWay: false, isHalted: true, onPlay: say('play') }
    const stage = document.createElement('div')
    const viewer = document.createElement('div')

    const show = (of: StepRun | null) =>
      act(async () =>
        page.root.render(<StageSteps stageRef={{ current: stage }} run={of} start={start} {...playing} />),
      )

    stage.append(viewer)

    await show(null)
    expect(page.container.textContent).toBe('')

    await fillScreenWith(viewer)
    expect(viewer.textContent).toBe('7 momentsStart review')
    viewer.querySelector('button')?.click()
    expect(pressed).toEqual(['start'])

    // the browser has Escape for itself there
    await show(run)
    expect(viewer.textContent).toContain('Close')
    expect(viewer.textContent).not.toContain('Esc')

    await fillScreenWith(null)
    expect(viewer.textContent).toBe('')
    expect(labels()).toContain('CloseEsc')
  })

  test('leaves fullscreen before going back to the page', async () => {
    const happened: string[] = []

    leaveFullscreen(() => happened.push('back'))
    expect(happened).toEqual(['back'])

    await fillScreenWith(page.container)

    document.exitFullscreen = async () => {
      happened.push('out')
    }

    leaveFullscreen(() => happened.push('back'))
    await fillScreenWith(null)
    expect(happened).toEqual(['back', 'out', 'back'])
  })
})

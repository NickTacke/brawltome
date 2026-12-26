import { beforeEach, describe, expect, test } from 'bun:test'
import { act } from 'react'
import { StageCall } from '../src/components/match/page/steps/StageCall'
import { StepBar } from '../src/components/match/page/steps/StepBar'
import type { StepRun } from '../src/components/match/page/steps/step-run'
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

    await act(async () => page.root.render(<StageCall run={run} {...playing} />))
    await playTo(1000)

    expect(page.container.textContent).toContain('Stock 21/3')
    expect(labels()).toEqual(['NextN', 'Play stringSpace', 'PreviousP', 'CloseEsc'])
  })
})

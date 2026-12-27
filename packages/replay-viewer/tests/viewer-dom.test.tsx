import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import type {
  ArtAdapter,
  OverlayFrame,
  PlayerDrawing,
  SidekickDrawing,
  StillOptions,
  ViewerArt,
} from '@brawltome/match-drawing'
import { slotColor } from '@brawltome/match-drawing'
import {
  fakeContext,
  imagesOf,
  stageWithBlastZones,
  textsOf,
  timelineWithSidekick,
  viewerTimeline,
} from '@brawltome/match-drawing/testing'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import type { ComponentProps, ReactNode } from 'react'
import { act, createRef, useState } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { PlayToOptions, PlayToResult } from '../src/hooks/play-to'
import { IDLE_MS } from '../src/hooks/use-idle-controls'
import type { MatchPlayerProps, ReplayViewerHandle } from '../src/player/MatchPlayer'
import { MatchPlayer } from '../src/player/MatchPlayer'
import { ReplayViewer } from '../src/ReplayViewer'
import type { ReplayAnswer, ReplayMatchInput } from '../src/source/replay-answer'
import { VIEWER_CSS } from '../src/ui/styles'

const timeline = viewerTimeline()

// the frames the clock asked for and hasn't had yet, run when the test says a frame has come
const waitingFrames = new Map<number, FrameRequestCallback>()
let nextFrameId = 1
let frameNowMs = 0

function runFrames(count: number, elapsedMs = 16): void {
  for (let index = 0; index < count; index++) {
    frameNowMs += elapsedMs

    const callbacks = [...waitingFrames.values()]

    waitingFrames.clear()

    act(() => {
      for (const callback of callbacks) {
        callback(frameNowMs)
      }
    })
  }
}

const swappedGlobals = ['requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const

// a canvas has one context, however often it is asked for
const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>()

let globalsBefore: Map<string, PropertyDescriptor | undefined>
let root: Root | undefined
let container: HTMLElement

beforeAll(() => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

  globalThis.requestAnimationFrame = (callback) => {
    const id = nextFrameId++

    waitingFrames.set(id, callback)

    return id
  }

  globalThis.cancelAnimationFrame = (id) => {
    waitingFrames.delete(id)
  }

  // happy-dom lays nothing out and has no canvas, so the stage gets a size and the canvas a context that draws nothing
  HTMLElement.prototype.getBoundingClientRect = () => DOMRect.fromRect({ width: 640, height: 360 })

  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement) {
      const context = contexts.get(this) ?? fakeContext(this)

      contexts.set(this, context)

      return context
    },
  })
})

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  waitingFrames.clear()
})

afterAll(async () => {
  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

function mount(page: ReactNode): void {
  container = document.createElement('div')
  document.body.append(container)
  root ??= createRoot(container)
  act(() => root?.render(page))
}

function render(props: Partial<MatchPlayerProps> = {}) {
  const handle = createRef<ReplayViewerHandle>()

  const player = (next: Partial<MatchPlayerProps>) => (
    <MatchPlayer ref={handle} timeline={timeline} art={defaultArt} players={[]} {...next} />
  )

  mount(player(props))

  return { handle, rerender: (next: Partial<MatchPlayerProps>) => act(() => root?.render(player(next))) }
}

function stepOf(handle: { current: ReplayViewerHandle | null }): number | undefined {
  return handle.current?.getStep()
}

function button(name: string): HTMLButtonElement {
  const found = [...container.querySelectorAll('button')].find(
    (element) => element.getAttribute('aria-label') === name || element.textContent === name,
  )

  if (!found) {
    throw new Error(`no button called ${name}`)
  }

  return found
}

function pressOnWindow(key: string): void {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

function press(key: string): void {
  act(() => {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
}

function recordingArt(options: { isReady?: () => boolean; preload?: ArtAdapter['preload'] } = {}) {
  const players: PlayerDrawing[] = []

  const art: ArtAdapter = {
    preload: options.preload,
    drawPlayer: (_, player) => {
      players.push(player)

      return options.isReady?.() ?? true
    },
  }

  return { art, players }
}

const defaultArt = recordingArt().art

describe('uncontrolled', () => {
  test('plays from the first step at game speed', () => {
    const { handle } = render({ defaultPlaying: true })

    expect(stepOf(handle)).toBe(0)

    // the first frame only starts the clock
    runFrames(3)

    expect(stepOf(handle)).toBe(2)
    expect(button('Pause')).toBeDefined()
  })

  test('stops at the last step', () => {
    const { handle } = render({ defaultPlaying: true, defaultStep: 620 })

    runFrames(10)

    expect(stepOf(handle)).toBe(625)
    expect(button('Play')).toBeDefined()
  })

  test('a frame step moves one whole step and pauses', () => {
    const { handle } = render({ defaultPlaying: true, defaultStep: 100.4 })

    button('Pause').focus()
    press('.')

    expect(stepOf(handle)).toBe(101)
    expect(button('Play')).toBeDefined()
  })
})

describe('controlled', () => {
  test('shows the step it is given and reports the change instead of making it', () => {
    const changes: number[] = []
    const { handle, rerender } = render({ step: 100, onStepChange: (step) => changes.push(step) })

    button('Play').focus()
    press('.')

    expect(changes).toEqual([101])
    expect(stepOf(handle)).toBe(100)

    rerender({ step: 101, onStepChange: (step) => changes.push(step) })

    expect(stepOf(handle)).toBe(101)
  })

  test('only plays while playing is true', () => {
    const playingChanges: boolean[] = []
    const stepChanges: number[] = []

    const { rerender } = render({
      playing: false,
      onPlayingChange: (playing) => playingChanges.push(playing),
      onStepChange: (step) => stepChanges.push(step),
    })

    act(() => button('Play').click())
    runFrames(3)

    expect(playingChanges).toEqual([true])
    expect(stepChanges).toEqual([])

    rerender({ playing: true, onStepChange: (step) => stepChanges.push(step) })
    runFrames(3)

    expect(stepChanges).toEqual([1, 2])
  })
})

describe('the handle', () => {
  test('seeks by step and by time, clamped to the match', () => {
    const { handle } = render()

    act(() => handle.current?.seek(5000))

    expect(stepOf(handle)).toBe(625)

    act(() => handle.current?.seekTime(1000))

    expect(stepOf(handle)).toBe(62.5)
  })

  test('plays, pauses and steps', () => {
    const { handle } = render()

    act(() => handle.current?.play())
    runFrames(2)

    expect(stepOf(handle)).toBe(1)

    act(() => handle.current?.stepBy(10))

    expect(stepOf(handle)).toBe(11)
    expect(button('Play')).toBeDefined()
    expect(handle.current?.getCanvas()).toBeInstanceOf(HTMLCanvasElement)
  })

  test('stays the same while it plays, so a page can keep it in state', () => {
    const handles: Array<ReplayViewerHandle | null> = []

    function Page() {
      const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)

      handles.push(viewer)

      return <MatchPlayer ref={setViewer} timeline={timeline} art={defaultArt} players={[]} defaultPlaying />
    }

    mount(<Page />)
    runFrames(5)

    const shown = new Set(handles.filter((viewer) => viewer !== null))
    const [viewer] = shown

    expect(shown.size).toBe(1)
    expect(viewer?.getStep()).toBeGreaterThan(0)
  })
})

describe('drawStill', () => {
  function stillCanvas() {
    const canvas = document.createElement('canvas')

    canvas.width = 320
    canvas.height = 180

    const context = fakeContext(canvas)

    canvas.getContext = (() => context) as unknown as HTMLCanvasElement['getContext']

    return { canvas, context }
  }

  test('draws another step and leaves the replay where it is', () => {
    const { art, players } = recordingArt()
    const { handle } = render({ art, defaultStep: 100 })
    const { canvas } = stillCanvas()

    players.length = 0

    expect(handle.current?.drawStill(canvas, { step: 150 })).toBe(true)
    expect(players).toHaveLength(2)
    expect(stepOf(handle)).toBe(100)
  })

  test('has over it what the View menu has on, when it asks for that', () => {
    const turns: boolean[] = []
    let drawings = 0

    const drawOverlay = () => {
      drawings += 1
    }

    const overlaySwitch = { label: 'Moves and knockback', onChange: (isOn: boolean) => turns.push(isOn) }
    const { handle } = render({ drawOverlay, overlaySwitch })
    const { canvas } = stillCanvas()

    const drawingsOf = (options: Partial<StillOptions>) => {
      const before = drawings

      handle.current?.drawStill(canvas, { step: 150, ...options })

      return drawings - before
    }

    expect(drawingsOf({ showOverlays: true })).toBe(0)

    act(() => button('View').click())
    act(() => switchOf('Moves and knockback')?.click())

    expect(turns).toEqual([true])
    expect([drawingsOf({ showOverlays: true }), drawingsOf({})]).toEqual([1, 0])
  })

  test('lays a faint player over the picture as one image', () => {
    const { handle } = render()
    const { canvas, context } = stillCanvas()

    const drawOverlay: StillOptions['drawOverlay'] = (_, frame) => {
      frame.drawPlayer(1, 150, { opacity: 0.4 })
    }

    handle.current?.drawStill(canvas, { step: 150, showPlayers: false, drawOverlay })

    expect(imagesOf(context)).toHaveLength(1)
    expect(imagesOf(context)[0]).toMatchObject({ box: [0, 0], transform: [1, 0, 0, 1, 0, 0] })
  })
})

describe('playTo', () => {
  function playTo(handle: { current: ReplayViewerHandle | null }, step: number, options?: PlayToOptions) {
    let settled: Promise<PlayToResult> = Promise.resolve('interrupted')

    act(() => {
      settled = handle.current?.playTo(step, options) ?? settled
    })

    return settled
  }

  test('plays from a step and stops exactly on the target, paused', async () => {
    const { handle } = render()
    const arrival = playTo(handle, 100, { from: 50 })

    expect(stepOf(handle)).toBe(50)

    runFrames(80)

    expect(await arrival).toBe('arrived')
    expect(stepOf(handle)).toBe(100)
    expect(button('Play')).toBeDefined()
  })

  test('a long frame never runs past the target', async () => {
    const { handle } = render({ defaultStep: 100 })
    const arrival = playTo(handle, 103)

    runFrames(3, 100)

    expect(await arrival).toBe('arrived')
    expect(stepOf(handle)).toBe(103)
  })

  test('the last slowMs play at 0.3 of the speed', () => {
    const { handle } = render()

    void playTo(handle, 200, { from: 100, slowMs: 320 })

    // the first frame only starts the clock; 320 ms is 20 steps
    runFrames(81)

    expect(stepOf(handle)).toBe(180)

    runFrames(1)

    expect(stepOf(handle)).toBeCloseTo(180.3)
  })

  test('a seek, a pause or another playTo interrupts it', async () => {
    const { handle } = render()

    const seeked = playTo(handle, 300)

    act(() => handle.current?.seek(10))

    expect(await seeked).toBe('interrupted')

    const paused = playTo(handle, 300)

    act(() => handle.current?.pause())

    expect(await paused).toBe('interrupted')

    const replaced = playTo(handle, 300)
    const next = playTo(handle, 20)

    expect(await replaced).toBe('interrupted')

    runFrames(20)

    expect(await next).toBe('arrived')
  })

  test('a target behind where it starts lands on it at once', async () => {
    const { handle } = render({ defaultStep: 200, defaultPlaying: true })

    expect(await playTo(handle, 150)).toBe('arrived')
    expect(stepOf(handle)).toBe(150)
    expect(button('Play')).toBeDefined()
  })

  test('with loop on, it still stops on a target at or near the end', async () => {
    const { handle } = render({ loop: true })
    const atEnd = playTo(handle, 625, { from: 600 })

    runFrames(40)

    expect(await atEnd).toBe('arrived')
    expect(stepOf(handle)).toBe(625)

    const nearEnd = playTo(handle, 622, { from: 620 })

    runFrames(2, 100)

    expect(await nearEnd).toBe('arrived')
    expect(stepOf(handle)).toBe(622)
  })

  test('a step the page moves by itself interrupts it', async () => {
    const steps: number[] = []
    const props = { onStepChange: (step: number) => steps.push(step) }
    const { handle, rerender } = render({ ...props, step: 100 })
    const arrival = playTo(handle, 300)

    rerender({ ...props, step: 500 })

    expect(await arrival).toBe('interrupted')
  })

  // a page that keeps the step itself, as whole steps, and can move it
  function mountRoundingPage() {
    const handle = createRef<ReplayViewerHandle>()
    let setPageStep: (step: number) => void = () => {}

    function RoundingPage() {
      const [step, setStep] = useState(50)

      setPageStep = setStep

      return (
        <MatchPlayer
          ref={handle}
          timeline={timeline}
          art={defaultArt}
          players={[]}
          step={step}
          onStepChange={(next) => setStep(Math.round(next))}
        />
      )
    }

    mount(<RoundingPage />)

    return { handle, setPageStep }
  }

  test('a page that steps back from a half step it shows rounded interrupts it', async () => {
    const { handle, setPageStep } = mountRoundingPage()
    const arrival = playTo(handle, 100)

    // 8 ms is half a step: the viewer is at 50.5 and the page shows 51
    runFrames(2, 8)

    expect(stepOf(handle)).toBe(51)

    act(() => setPageStep(50))

    expect(await arrival).toBe('interrupted')
  })

  test('a page that passes its step back rounded plays at the real speed and still arrives', async () => {
    const { handle } = mountRoundingPage()

    // 7 ms frames move under half a step each, which rounding alone would throw away
    act(() => handle.current?.play())
    runFrames(161, 7)

    // 160 frames of 7 ms are 70 steps
    expect(stepOf(handle)).toBe(120)

    act(() => handle.current?.pause())

    const arrival = playTo(handle, 170, { slowMs: 500 })

    runFrames(300, 7)

    expect(await arrival).toBe('arrived')
    expect(stepOf(handle)).toBe(170)
  })

  test('a page that owns playing and pauses interrupts it', async () => {
    const { handle, rerender } = render({ playing: true })
    const arrival = playTo(handle, 300)

    rerender({ playing: false })

    expect(await arrival).toBe('interrupted')
  })

  test('a frame step or the play button interrupts it', async () => {
    const { handle } = render()
    const stepped = playTo(handle, 300)

    act(() => handle.current?.stepBy(1))

    expect(await stepped).toBe('interrupted')

    const toggled = playTo(handle, 300)

    act(() => button('Pause').click())

    expect(await toggled).toBe('interrupted')
  })

  test('a target past the end stops on the end; a step that is no number moves nothing', async () => {
    const { handle } = render({ defaultStep: 600 })
    const pastEnd = playTo(handle, Number.POSITIVE_INFINITY)

    runFrames(30)

    expect(await pastEnd).toBe('arrived')
    expect(stepOf(handle)).toBe(625)
    expect(await playTo(handle, Number.NaN)).toBe('interrupted')
    expect(await playTo(handle, 100, { from: Number.NaN })).toBe('interrupted')
    expect(stepOf(handle)).toBe(625)
    expect(button('Play')).toBeDefined()
  })

  test('the viewer going away settles it', async () => {
    const { handle } = render()
    const arrival = playTo(handle, 300)

    act(() => root?.unmount())
    root = undefined

    expect(await arrival).toBe('interrupted')
  })
})

describe('onSeek', () => {
  test('reports seeks made with the keys and the track, where they landed', () => {
    const seeks: number[] = []
    const { handle } = render({ defaultStep: 100, onSeek: (step) => seeks.push(step) })

    button('Play').focus()
    press('.')
    press('l')
    press('End')
    press('Home')

    const track = container.querySelector<HTMLElement>('[role="slider"]')

    track?.focus()

    act(() => {
      track?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })

    expect(seeks).toEqual([101, 414, 625, 0, 62.5])
    expect(stepOf(handle)).toBe(62.5)
  })

  test('reports a press and a drag on the track, and play at the end starting again', () => {
    const seeks: number[] = []
    const { handle } = render({ onSeek: (step) => seeks.push(step) })
    const track = container.querySelector<HTMLElement>('[role="slider"]')

    if (!track) {
      throw new Error('no track')
    }

    track.setPointerCapture = () => undefined
    track.hasPointerCapture = () => true

    act(() => {
      track.dispatchEvent(new PointerEvent('pointerdown', { clientX: 320, button: 0, bubbles: true }))
      track.dispatchEvent(new PointerEvent('pointermove', { clientX: 640, bubbles: true }))
    })

    expect(seeks).toEqual([313, 625])

    act(() => button('Play').click())

    expect(seeks).toEqual([313, 625, 0])
    expect(stepOf(handle)).toBe(0)
  })

  test('the handle playing at the end starts again without a report', () => {
    const seeks: number[] = []
    const { handle } = render({ defaultStep: 625, onSeek: (step) => seeks.push(step) })

    act(() => handle.current?.toggle())

    expect(stepOf(handle)).toBe(0)
    expect(seeks).toEqual([])
  })

  test('says nothing for the clock or the handle', async () => {
    const seeks: number[] = []
    const { handle } = render({ defaultPlaying: true, onSeek: (step) => seeks.push(step) })

    runFrames(5)
    act(() => handle.current?.seek(300))
    act(() => handle.current?.stepBy(2))

    let arrival: Promise<PlayToResult> = Promise.resolve('interrupted')

    act(() => {
      arrival = handle.current?.playTo(320) ?? arrival
    })

    runFrames(30)

    expect(await arrival).toBe('arrived')
    expect(seeks).toEqual([])
  })

  test('a marker picked with N is reported as a seek first', () => {
    const events: string[] = []

    render({
      markers: [{ id: 'one', step: 200 }],
      onSeek: (step) => events.push(`seek ${step}`),
      onMarkerSelect: (id) => events.push(`marker ${id}`),
    })

    button('Play').focus()
    press('n')

    expect(events).toEqual(['seek 200', 'marker one'])
  })
})

describe('the keyboard', () => {
  test('acts while focus is inside the viewer', () => {
    const { handle } = render({ defaultStep: 50 })

    button('Play').focus()
    press('.')
    press('.')
    press('l')

    expect(stepOf(handle)).toBe(52 + 313)
  })

  test('leaves keys alone when focus is elsewhere, or keyboard is off', () => {
    const outside = document.createElement('button')

    document.body.append(outside)

    const { handle, rerender } = render({ defaultStep: 50 })

    outside.focus()
    press('.')

    expect(stepOf(handle)).toBe(50)

    rerender({ defaultStep: 50, keyboard: false })
    button('Play').focus()
    press('.')

    expect(stepOf(handle)).toBe(50)
  })
})

describe('the art adapter', () => {
  test('gets each player with the colour from the players prop', () => {
    const { art, players } = recordingArt()

    render({ art, defaultStep: 310, players: [{ slot: 1, color: '#ffffff' }] })

    expect(players.find((player) => player.slot === 1)).toMatchObject({
      color: '#ffffff',
      weapon: 'Sword',
      facingRight: true,
      step: 310,
    })

    expect(players.find((player) => player.slot === 2)).toMatchObject({ facingRight: false })
  })

  test('draws nothing while preload runs, then draws', async () => {
    let finishPreload = () => {}

    const preload = () =>
      new Promise<void>((resolve) => {
        finishPreload = resolve
      })

    const { art, players } = recordingArt({ preload })

    render({ art })

    expect(players).toEqual([])

    await act(async () => finishPreload())

    expect(players.length).toBeGreaterThan(0)
  })

  test('a failed preload is reported, and no player is drawn', async () => {
    const errors: Error[] = []
    const { art, players } = recordingArt({ preload: () => Promise.reject(new Error('art server down')) })

    render({ art, onError: (error) => errors.push(error) })
    await act(async () => {})

    expect(errors.map((error) => error.message)).toEqual(['art server down'])
    expect(players).toEqual([])
  })

  test('the clock holds while the art says it is not loaded', () => {
    let isReady = false
    const { art } = recordingArt({ isReady: () => isReady })
    const { handle } = render({ art, defaultPlaying: true })

    runFrames(10)

    expect(stepOf(handle)).toBe(0)

    isReady = true
    runFrames(3)

    expect(stepOf(handle)).toBeGreaterThan(0)
  })

  test('art still on its way holds the clock however long it takes, never drawing the player another way', () => {
    const { art } = recordingArt({ isReady: () => false })
    const { handle } = render({ art, defaultPlaying: true })

    runFrames(100, 100)

    expect(stepOf(handle)).toBe(0)
  })
})

test('overlay toggles change what the viewer shows', () => {
  const changes: string[][] = []

  render({
    onOverlaysChange: (overlays) =>
      changes.push(Object.entries(overlays).flatMap(([name, isOn]) => (isOn ? [name] : []))),
  })

  expect(container.querySelector('.btv-inputs')).toBeNull()

  act(() => button('View').click())

  const inputs = [...container.querySelectorAll('label')].find((label) => label.textContent === 'Inputs')

  act(() => inputs?.click())

  expect(changes.at(-1)).toContain('inputs')

  const shownKeys = [...container.querySelectorAll('.btv-key')].map((key) => key.textContent)

  expect(shownKeys).toEqual(['→'])
})

test('a page that renders again with the same overlays draws no frame for it', () => {
  let drawn = 0

  const drawOverlay = () => {
    drawn += 1
  }

  const props = { overlays: { hitboxes: true }, drawOverlay }
  const { rerender } = render(props)
  const drawnAtFirst = drawn

  rerender({ ...props })

  expect(drawnAtFirst).toBeGreaterThan(0)
  expect(drawn).toBe(drawnAtFirst)
})

test('the inputs sit on the stage, so turning them on never grows the page', () => {
  render({ defaultOverlays: { inputs: true } })

  expect(container.querySelector('.btv-stage .btv-inputs')).not.toBeNull()
})

// the switches of the View menu, which has to be open
// a failed expect on an element itself prints the whole page, which takes many seconds
const hasSwitch = (name: string) => switchOf(name) !== undefined

const switchOf = (name: string) => [...container.querySelectorAll('label')].find((label) => label.textContent === name)

test("the stage's corner shows the players, until damage and stocks is turned off", () => {
  render({
    players: [
      { slot: 1, name: 'TTM | HAKAI' },
      { slot: 2, name: 'Cavalo Silva' },
    ],
    defaultStep: 310,
  })

  const shown = [...container.querySelectorAll('.btv-hud-player')].map((player) =>
    ['name', 'stocks', 'damage'].map((part) => player.querySelector(`.btv-hud-${part}`)?.textContent),
  )

  expect(shown).toEqual([
    ['HAK', '3', '37'],
    ['CAV', '2', '0'],
  ])

  expect(container.querySelector('.btv-hud-player .btv-said')?.textContent).toBe(
    'TTM | HAKAI: 37 damage, stocks left: 3',
  )

  act(() => button('View').click())
  act(() => switchOf('Damage')?.click())

  expect(container.querySelector('.btv-hud')).toBeNull()
})

test('two teams stand in a row each', () => {
  const [first, second] = timeline.state

  if (!first || !second) {
    throw new Error('the fixture has two players')
  }

  const state = [first, second, { ...first, slot: 3 }, { ...second, slot: 4 }]
  const players = [1, 2, 3, 4].map((slot) => ({ slot, side: slot % 2 }))

  render({ timeline: { ...timeline, state }, players, defaultStep: 10 })

  const rows = [...container.querySelectorAll('.btv-hud-players')]

  expect(rows.map((row) => row.children.length)).toEqual([2, 2])
})

test('names over players and the KO line wait to be turned on', () => {
  render({
    timeline: { ...timeline, events: [{ step: 400, type: 'ko', player: 1, killer: 2 }] },
    defaultStep: 421,
  })

  expect(container.querySelector('.btv-hud-rows')).not.toBeNull()
  expect(container.querySelector('.btv-ko')).toBeNull()

  act(() => button('View').click())
  expect(switchOf('Names')?.querySelector('input')?.checked).toBe(false)
  act(() => switchOf('KOs')?.click())
  act(() => switchOf('Damage')?.click())

  act(() => button('View').click())

  expect(container.querySelector('.btv-ko') !== null).toBe(true)
  expect(container.querySelector('.btv-hud-rows') === null).toBe(true)
})

test('a group of overlays is shown or hidden at once, and the other group stays as it was', () => {
  const changes: unknown[] = []

  render({ onOverlaysChange: (overlays) => changes.push(overlays) })
  act(() => button('View').click())

  act(() => button('In the game: show all').click())
  expect(changes.at(-1)).toMatchObject({ hud: true, names: true, inputs: false, trail: false })

  act(() => button('In the game: hide all').click())
  expect(changes.at(-1)).toMatchObject({ hud: false, names: false })
})

test('each picture shows what its overlay draws, whatever is on over the stage', async () => {
  render({ defaultOverlays: { hud: false, names: true } })
  act(() => button('View').click())
  await act(() => Bun.sleep(20))

  const tileOf = (name: string) => switchOf(name)?.closest('.btv-tile')

  expect(tileOf('Damage')?.querySelectorAll('.btv-hud-rows')).toHaveLength(1)
  expect(tileOf('Inputs')?.querySelectorAll('.btv-inputs')).toHaveLength(1)
  expect(tileOf('Trail')?.querySelectorAll('.btv-hud-rows, .btv-inputs')).toHaveLength(0)

  const namesIn = (name: string) => {
    const canvas = tileOf(name)?.querySelector('canvas')
    const context = canvas ? contexts.get(canvas) : undefined

    return context ? textsOf(context).length : undefined
  }

  expect(namesIn('Names')).toBeGreaterThan(0)
  expect(namesIn('Trail')).toBe(0)
})

test('the camera pictures show the match each its own way', async () => {
  const scales = new Map<HTMLCanvasElement, number>()

  const art: ArtAdapter = {
    drawPlayer: (ctx, { scale }) => {
      scales.set(ctx.canvas, scale)

      return true
    },
  }

  // a stage much larger than what the game's camera shows of it
  const stage = {
    ...stageWithBlastZones,
    cameraBounds: [-5000, -4000, 12_000, 8000] as [number, number, number, number],
  }

  render({ art, timeline: { ...timeline, stage }, defaultStep: 310 })
  act(() => button('View').click())
  await act(() => Bun.sleep(20))

  const scaleIn = (name: string) => {
    const canvas = button(name).closest('.btv-tile')?.querySelector('canvas')

    return canvas ? scales.get(canvas) : undefined
  }

  expect(scaleIn('Whole stage')).toBeGreaterThan(0)
  expect(scaleIn('Game')).toBeGreaterThan(scaleIn('Whole stage') ?? 0)
})

test('a picture is drawn again until the art is there', async () => {
  const drawn = { isThere: false, count: 0 }

  const art = {
    drawPlayer: () => {
      drawn.count += 1

      return drawn.isThere
    },
  }

  render({ art })
  act(() => button('View').click())
  await act(() => Bun.sleep(20))

  const { count } = drawn

  drawn.isThere = true
  await act(() => Bun.sleep(250))
  expect(drawn.count).toBeGreaterThan(count)

  const { count: countThere } = drawn

  await act(() => Bun.sleep(250))
  expect(drawn.count).toBe(countThere)
})

test('the menu marks the camera in use', () => {
  render()
  act(() => button('View').click())
  expect(button('Game').getAttribute('aria-pressed')).toBe('true')

  act(() => button('Whole stage').click())
  expect(button('Whole stage').getAttribute('aria-pressed')).toBe('true')
  expect(button('Game').getAttribute('aria-pressed')).toBe('false')
})

test('a KO is told in a line over the stage, with a -1 on the stock it cost', () => {
  render({
    defaultOverlays: { knockouts: true },
    timeline: { ...timeline, events: [{ step: 400, type: 'ko', player: 1, killer: 2 }] },
    players: [
      { slot: 1, name: 'HAKAI', portraitUrl: 'https://example.com/hakai.png' },
      { slot: 2, name: 'TTM | Cavalo Silva the Third', portraitUrl: 'https://example.com/cavalo.png' },
    ],
    defaultStep: 421,
  })

  const names = [...container.querySelectorAll('.btv-ko .btv-hud-name')].map((name) => name.textContent)
  const portraits = [...container.querySelectorAll<HTMLImageElement>('.btv-ko img')].map((image) => image.src)

  expect(container.querySelector('.btv-ko .btv-said')?.textContent).toBe(
    'TTM | Cavalo Silva the Third knocked out HAKAI',
  )

  expect(names).toEqual(['CAV', 'HAK'])
  expect(portraits).toEqual(['https://example.com/cavalo.png', 'https://example.com/hakai.png'])
  expect([...container.querySelectorAll('.btv-hud-loss')].map((loss) => loss.textContent)).toEqual(['-1'])
})

test('the line of a KO comes in with its step, and greys only the one knocked out', () => {
  render({
    defaultOverlays: { knockouts: true },
    timeline: { ...timeline, events: [{ step: 400, type: 'ko', player: 1, killer: 2 }] },
    players: [
      { slot: 1, name: 'HAKAI', portraitUrl: 'https://example.com/hakai.png' },
      { slot: 2, name: 'Cavalo', portraitUrl: 'https://example.com/cavalo.png' },
    ],
    defaultStep: 414,
  })

  const picture = (name: string) => container.querySelector(`.btv-ko img[src$="${name}.png"]`)

  expect(container.querySelector<HTMLElement>('.btv-ko')?.style.opacity).toBe('0.5')
  expect(getComputedStyle(picture('hakai') as Element).filter).toContain('grayscale')
  expect(getComputedStyle(picture('cavalo') as Element).filter).not.toContain('grayscale')
})

test('the damage number stops at full red, while the arc goes on darker', () => {
  const [first, ...others] = timeline.state

  if (!first) {
    throw new Error('the fixture has no first player')
  }

  const hurt = { ...timeline, state: [{ ...first, damage: [[0, 250]] as Array<[number, number]> }, ...others] }

  render({ timeline: hurt, defaultStep: 310 })

  expect(container.querySelector<HTMLElement>('.btv-hud-damage')?.style.color).toBe('rgb(255, 0, 0)')
  expect(container.querySelector('.btv-hud-arc-fill')?.getAttribute('stroke')).toBe('rgb(140, 0, 0)')
})

test("a portrait that doesn't load leaves the player's colour, until the page has another", () => {
  const { rerender } = render({ players: [{ slot: 1, portraitUrl: 'https://example.com/gone.png' }] })

  const image = container.querySelector('.btv-hud-portrait img')

  act(() => {
    image?.dispatchEvent(new Event('error'))
  })

  expect(image).not.toBeNull()
  expect(container.querySelector('.btv-hud-portrait img')).toBeNull()

  rerender({ players: [{ slot: 1, portraitUrl: 'https://example.com/here.png' }] })

  expect(container.querySelector('.btv-hud-portrait img')).not.toBeNull()
})

describe("the head the match's art has", () => {
  const face = (name: string, x: number) => ({
    url: `https://art.test/${name}.webp`,
    x,
    y: -0.25,
    width: 0.6,
    height: 1.1,
  })

  const head = { ...face('head', 0.2), ko: face('ko', 0.1), victory: face('victory', 0.3) }
  const portrait = () => container.querySelector<HTMLElement>('.btv-hud-rows .btv-hud-portrait')
  const shownIn = (selector: string) => container.querySelector<HTMLImageElement>(`${selector} img`)?.src

  test('stands out over its disc, in the place it has there', () => {
    render({ players: [{ slot: 1, head }] })

    const image = portrait()?.querySelector('img')

    expect(portrait()?.hasAttribute('data-head')).toBe(true)
    expect(image?.src).toBe('https://art.test/head.webp')
    expect(image?.style.cssText).toBe('left: 0.2em; top: -0.25em; width: 0.6em; height: 1.1em;')
  })

  test("leaves the page's own portrait on top, cut round", () => {
    render({ players: [{ slot: 1, head, portraitUrl: 'https://example.com/mine.png' }] })

    expect(shownIn('.btv-hud-rows')).toBe('https://example.com/mine.png')
    expect(portrait()?.hasAttribute('data-head')).toBe(false)
  })

  test("gives way to the tile's picture when it doesn't load, and that to the player's colour", () => {
    const tilePictureUrl = 'https://example.com/tile.png'

    render({ players: [{ slot: 1, head, tilePictureUrl }] })

    const fail = () => act(() => void portrait()?.querySelector('img')?.dispatchEvent(new Event('error')))

    fail()

    expect(shownIn('.btv-hud-rows')).toBe(tilePictureUrl)
    expect(portrait()?.hasAttribute('data-head')).toBe(false)

    fail()

    expect(portrait()?.querySelector('img')).toBeNull()
  })

  test("takes the place of the tile's picture only once it has loaded", () => {
    const tilePictureUrl = 'https://example.com/tile.png'
    const { rerender } = render({ players: [{ slot: 1, tilePictureUrl }] })
    const images = () => [...(portrait()?.querySelectorAll('img') ?? [])]
    const seen = () => images().filter((image) => image.style.visibility !== 'hidden')
    const load = (image: Element | undefined) => act(() => void image?.dispatchEvent(new Event('load')))

    load(images()[0])
    rerender({ players: [{ slot: 1, tilePictureUrl, head }] })

    expect(images()).toHaveLength(2)
    expect(seen().map((image) => image.src)).toEqual([tilePictureUrl])
    expect(portrait()?.hasAttribute('data-head')).toBe(false)

    load(images().find((image) => image.src === head.url))

    expect(images().map((image) => image.src)).toEqual([head.url])
    expect(seen()).toHaveLength(1)
    expect(portrait()?.hasAttribute('data-head')).toBe(true)
  })

  test('loads the faces to come before they show', () => {
    const ImageBefore = globalThis.Image
    const asked: string[] = []

    globalThis.Image = class {
      set src(url: string) {
        asked.push(url)
      }
    } as unknown as typeof Image

    try {
      const { rerender } = render({ players: [{ slot: 1, head }], overlays: {} })

      expect(asked).toEqual([head.url, head.ko.url])

      rerender({ players: [{ slot: 1, head }], overlays: { knockouts: true } })

      expect(asked).toContain(head.victory.url)
    } finally {
      globalThis.Image = ImageBefore
    }
  })

  test('is told a KO with the face of the winner and of the one knocked out', () => {
    render({
      defaultOverlays: { knockouts: true },
      timeline: { ...timeline, events: [{ step: 400, type: 'ko', player: 1, killer: 2 }] },
      players: [
        { slot: 1, head },
        { slot: 2, head },
      ],
      defaultStep: 421,
    })

    const faces = [...container.querySelectorAll<HTMLImageElement>('.btv-ko img')].map((image) => image.src)

    expect(faces).toEqual(['https://art.test/victory.webp', 'https://art.test/ko.webp'])
  })
})

describe('an overlay of the page', () => {
  const drawnWith = (overlaySwitch: MatchPlayerProps['overlaySwitch']) => {
    const drawn = { count: 0 }

    const drawOverlay = () => {
      drawn.count += 1
    }

    render({ drawOverlay, overlaySwitch })

    return drawn
  }

  test('is always drawn without a switch', () => {
    expect(drawnWith(undefined).count).toBeGreaterThan(0)
  })

  test('waits for its switch in the View menu', () => {
    const drawn = drawnWith({ label: 'Moves and knockback' })

    expect(drawn.count).toBe(0)

    act(() => button('View').click())
    act(() => switchOf('Moves and knockback')?.click())
    expect(drawn.count).toBeGreaterThan(0)
  })

  test('is drawn from the start when its switch begins turned on', () => {
    expect(drawnWith({ label: 'Moves and knockback', defaultOn: true }).count).toBeGreaterThan(0)
  })

  test('has no switch while the page draws nothing, and then starts as the switch says', () => {
    const overlaySwitch = { label: 'Moves and knockback', defaultOn: true }
    const { rerender } = render()

    act(() => button('View').click())
    rerender({ overlaySwitch })

    expect(hasSwitch('Moves and knockback')).toBe(false)

    rerender({ overlaySwitch, drawOverlay: () => {} })

    expect(switchOf('Moves and knockback')?.querySelector('input')?.checked).toBe(true)
  })
})

test('a draw call that throws every frame is reported once', () => {
  const errors: Error[] = []

  const art: ArtAdapter = {
    drawPlayer: () => {
      throw new Error('no sprite for Run')
    },
  }

  render({ art, defaultPlaying: true, onError: (error) => errors.push(error) })
  runFrames(30)

  expect(errors.map((error) => error.message)).toEqual(['no sprite for Run'])
})

test('playback waits for preload, however long it takes', async () => {
  let finishPreload = () => {}

  const preload = () =>
    new Promise<void>((resolve) => {
      finishPreload = resolve
    })

  const { art } = recordingArt({ preload })
  const { handle } = render({ art, defaultPlaying: true })

  runFrames(60, 100)

  expect(stepOf(handle)).toBe(0)

  await act(async () => finishPreload())
  runFrames(3)

  expect(stepOf(handle)).toBe(2)
})

test('a new timeline starts from its first step, paused', () => {
  const { handle, rerender } = render()

  act(() => handle.current?.play())
  runFrames(11)

  expect(stepOf(handle)).toBe(10)

  rerender({ timeline: viewerTimeline() })

  expect(stepOf(handle)).toBe(0)
  expect(button('Play')).toBeDefined()
})

test('a speed the page sets off the list shows on the button and in its menu, and one past 4x plays at 4x', () => {
  const { handle, rerender } = render({ speed: 0.75 })

  act(() => button('Speed, 0.75x').click())

  const chosen = container.querySelector('.btv-speed .btv-choice[aria-pressed="true"]')

  expect(chosen?.textContent).toBe('0.75x')

  rerender({ speed: 8 })
  act(() => handle.current?.play())
  runFrames(3)

  expect(button('Speed, 4x')).toBeDefined()
  expect(stepOf(handle)).toBe(8)
})

test('a speed picked in the menu is told to the page', () => {
  const speeds: number[] = []

  render({ onSpeedChange: (speed) => speeds.push(speed) })
  act(() => button('Speed, 1x').click())
  act(() => button('0.5x').click())

  expect(speeds).toEqual([0.5])
  expect(container.querySelector('.btv-menu-panel')).toBeNull()
  expect(document.activeElement).toBe(button('Speed, 0.5x'))
})

test('a menu closes when the focus moves on to another', () => {
  render()
  act(() => button('View').click())

  expect(container.querySelector('.btv-view .btv-menu-panel')).not.toBeNull()

  act(() => button('Speed, 1x').focus())

  expect(container.querySelector('.btv-menu-panel')).toBeNull()
})

test('a controlled step the page never moves stays where it is', () => {
  const changes: number[] = []
  const { handle } = render({ step: 100, playing: true, onStepChange: (step) => changes.push(step) })

  runFrames(4)

  expect(changes).toEqual([101, 101, 101])

  act(() => handle.current?.stepBy(1))
  act(() => handle.current?.stepBy(1))

  expect(changes.slice(3)).toEqual([101, 101])
})

describe('the names over players', () => {
  // the names of the last frame drawn
  function namesOn(handle: { current: ReplayViewerHandle | null }): string[] {
    const context = handle.current?.getCanvas()?.getContext('2d')

    return context
      ? textsOf(context)
          .slice(-2)
          .map(({ text }) => text)
      : []
  }

  const short = ['HAK', 'CAV']
  const whole = ['HAKAI', 'Cavalo Silva']

  const players = [
    { slot: 1, name: 'HAKAI' },
    { slot: 2, name: 'Cavalo Silva' },
  ]

  const named: Partial<MatchPlayerProps> = { players, defaultOverlays: { names: true }, defaultStep: 310 }

  // a real press has a pressure, on a mouse without a sensor too
  function clickOn(element: Element | null, pressure = 0.5): void {
    act(() => {
      element?.dispatchEvent(new PointerEvent('pointerdown', { pressure, bubbles: true }))
    })
  }

  // whether the viewer took the key, which then doesn't move the focus
  function pressTab(options: KeyboardEventInit = {}): boolean {
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...options })

    act(() => {
      document.activeElement?.dispatchEvent(event)
    })

    return event.defaultPrevented
  }

  function releaseTab(): void {
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Tab', bubbles: true }))
    })
  }

  test('are whole for as long as Tab is held, after a click in the viewer', () => {
    const { handle } = render(named)

    clickOn(container.querySelector('canvas'))
    expect(namesOn(handle)).toEqual(short)

    expect(pressTab()).toBe(true)
    expect(pressTab({ repeat: true })).toBe(true)
    expect(namesOn(handle)).toEqual(whole)

    releaseTab()
    expect(namesOn(handle)).toEqual(short)
  })

  test('take Tab with the focus on a button that was clicked', () => {
    const { handle } = render(named)

    clickOn(button('Play'))
    act(() => button('Play').focus())

    expect(pressTab()).toBe(true)
    expect(namesOn(handle)).toEqual(whole)
  })

  test('leave Tab to someone who got to the viewer by Tab', () => {
    const { handle } = render(named)

    act(() => button('Play').focus())

    expect(pressTab()).toBe(false)
    expect(namesOn(handle)).toEqual(short)
  })

  test('leave Tab alone while no names are shown', () => {
    render({ ...named, defaultOverlays: {} })
    clickOn(container.querySelector('canvas'))

    expect(pressTab()).toBe(false)
  })

  test('take Tab once the names are turned on in the menu', () => {
    const { handle, rerender } = render({ ...named, overlays: {} })

    clickOn(button('View'))
    rerender({ ...named, overlays: { names: true } })

    expect(pressTab()).toBe(true)
    expect(namesOn(handle)).toEqual(whole)
  })

  test('hand Tab back on Shift+Tab or Escape, until the next click', () => {
    render(named)

    const canvas = container.querySelector('canvas')

    clickOn(canvas)
    expect(pressTab({ shiftKey: true })).toBe(false)
    expect(pressTab()).toBe(false)

    clickOn(canvas)
    expect(pressTab()).toBe(true)
    releaseTab()

    press('Escape')
    expect(pressTab()).toBe(false)
  })

  test('hand Tab back on the Escape that closes a menu', () => {
    render(named)

    clickOn(button('View'))
    act(() => button('View').click())
    act(() => button('View').focus())
    press('Escape')

    expect(container.querySelector('.btv-menu-panel')).toBeNull()
    expect(pressTab()).toBe(false)
  })

  test("leave Tab to a form in the page's content, but take it after a click on the rest of that content", () => {
    const form = (
      <>
        <input aria-label="Note" />
        <label>
          <input type="range" /> Volume
        </label>
        <button type="button">Next</button>
      </>
    )

    render({ ...named, children: form })

    for (const control of container.querySelectorAll<HTMLElement>('.btv-page input')) {
      clickOn(control)
      act(() => control.focus())
      expect(pressTab()).toBe(false)
      act(() => control.blur())
    }

    clickOn(container.querySelector('.btv-page label'))
    expect(pressTab()).toBe(false)

    clickOn(button('Next'))
    act(() => button('Next').focus())
    expect(pressTab()).toBe(true)
  })

  test('leave Tab to a field in the seek line of the page', () => {
    render({ ...named, track: <input type="range" aria-label="Seek here" /> })

    clickOn(container.querySelector('.btv-seek-page input'))
    expect(pressTab()).toBe(false)
  })

  test("leave a Tab alone that the page's content handled", () => {
    const { handle } = render({
      ...named,
      children: (
        <button type="button" onKeyDown={(event) => event.preventDefault()}>
          Next
        </button>
      ),
    })

    clickOn(button('Next'))
    act(() => button('Next').focus())
    pressTab()

    expect(namesOn(handle)).toEqual(short)
  })

  test('leave Tab to the rest of the page', () => {
    render(named)

    const outside = document.createElement('button')

    document.body.append(outside)

    clickOn(outside)
    expect(pressTab()).toBe(false)

    clickOn(container.querySelector('canvas'))
    act(() => outside.focus())
    expect(pressTab()).toBe(false)

    clickOn(container.querySelector('canvas'))
    act(() => outside.blur())
    clickOn(outside)
    expect(pressTab()).toBe(false)

    outside.remove()
  })

  test('leave Tab to someone whose screen reader pressed a button', () => {
    render(named)

    clickOn(button('Play'), 0)
    act(() => button('Play').focus())

    expect(pressTab()).toBe(false)
  })

  test('leave Tab alone with Ctrl or Alt, which switch tabs and windows', () => {
    render(named)
    clickOn(container.querySelector('canvas'))

    expect(pressTab({ ctrlKey: true })).toBe(false)
    expect(pressTab({ altKey: true })).toBe(false)
    expect(pressTab()).toBe(true)
  })

  // a click in an iframe never tells the page around it
  test('hand Tab back once the focus went to another window or an iframe', () => {
    render(named)
    clickOn(container.querySelector('canvas'))
    act(() => void window.dispatchEvent(new Event('blur')))

    expect(pressTab()).toBe(false)
  })

  test('stay whole while another key is let go, and end with Tab wherever the focus is', () => {
    const { handle } = render({
      ...named,
      children: (
        <button type="button" onKeyUp={(event) => event.stopPropagation()}>
          Next
        </button>
      ),
    })

    const letGoOf = (key: string) => {
      act(() => void button('Next').dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true })))
    }

    clickOn(button('Next'))
    act(() => button('Next').focus())
    pressTab()
    letGoOf('k')
    expect(namesOn(handle)).toEqual(whole)

    letGoOf('Tab')
    expect(namesOn(handle)).toEqual(short)
  })

  test('are short again when the viewer can miss that Tab was let go', () => {
    const { handle, rerender } = render(named)

    const hold = () => {
      clickOn(container.querySelector('canvas'))
      pressTab()
      expect(namesOn(handle)).toEqual(whole)
    }

    hold()
    act(() => void window.dispatchEvent(new Event('blur')))
    expect(namesOn(handle)).toEqual(short)

    hold()
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Meta', metaKey: true })))
    expect(namesOn(handle)).toEqual(short)

    hold()
    rerender({ ...named, keyboard: false })
    expect(namesOn(handle)).toEqual(short)
  })
})

describe('the screen shake', () => {
  // where the level lies on the canvas, as the page's overlay is told
  function levelAt(props: Pick<MatchPlayerProps, 'camera' | 'overlays'>) {
    let levelToCanvas: OverlayFrame['levelToCanvas'] | undefined

    render({
      timeline: { ...timeline, shakes: [[300, 40]] },
      step: 300,
      drawOverlay: (_, frame) => {
        levelToCanvas = frame.levelToCanvas
      },
      ...props,
    })

    return levelToCanvas
  }

  const isOn = { shake: true }

  test('moves the level under the game camera once a page turns it on', () => {
    const still = levelAt({ camera: 'game', overlays: {} })

    expect(still).toBeDefined()
    expect(levelAt({ camera: 'game', overlays: isOn })).not.toEqual(still)
  })

  test('leaves the whole stage still', () => {
    const still = levelAt({ camera: 'stage', overlays: {} })

    expect(levelAt({ camera: 'stage', overlays: isOn })).toEqual(still)
  })

  function withLessMotion(run: () => void): void {
    const matchMediaBefore = window.matchMedia

    window.matchMedia = ((media: string) => ({
      matches: media.includes('prefers-reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia

    try {
      run()
    } finally {
      window.matchMedia = matchMediaBefore
    }
  }

  test('never moves for someone who asked for less motion', () => {
    withLessMotion(() => {
      const still = levelAt({ camera: 'game', overlays: {} })

      expect(levelAt({ camera: 'game', overlays: isOn })).toEqual(still)
    })
  })

  // what the View menu can turn on and off
  function switchesInMenu(): string | null | undefined {
    levelAt({ camera: 'game', overlays: {} })
    act(() => button('View').click())

    return container.querySelector('.btv-view .btv-menu-panel')?.textContent
  }

  test('has a switch in the View menu', () => {
    expect(switchesInMenu()).toContain('Screen shake')
  })

  test('has no switch for someone who asked for less motion', () => {
    withLessMotion(() => expect(switchesInMenu()).not.toContain('Screen shake'))
  })
})

test('the sidekicks have a switch only in a match that records them, and are off at first', () => {
  const art = { drawPlayer: () => {}, drawSidekick: () => {} }

  const { rerender } = render({ timeline: timelineWithSidekick(), art })

  act(() => button('View').click())
  expect(switchOf('Sidekicks')?.querySelector('input')?.checked).toBe(false)

  rerender({ timeline, art })
  expect(hasSwitch('Damage')).toBe(true)
  expect(hasSwitch('Sidekicks')).toBe(false)
})

test('the sidekicks have no switch once the art failed and portraits stand in', async () => {
  const standIn = { drawPlayer: () => {} }
  const down = () => Promise.reject(new Error('art server down'))

  render({
    timeline: timelineWithSidekick(),
    art: { drawPlayer: () => {}, drawSidekick: () => {}, preload: down },
    standIn,
    onError: () => {},
  })

  await act(async () => {})
  act(() => button('View').click())

  expect(hasSwitch('Damage')).toBe(true)
  expect(hasSwitch('Sidekicks')).toBe(false)
})

test('the sidekicks are drawn once they are turned on', () => {
  const drawn: string[] = []
  const drawSidekick = ({ state }: SidekickDrawing) => void drawn.push(state)
  const art = { drawPlayer: () => {}, drawSidekick: (_: unknown, sidekick: SidekickDrawing) => drawSidekick(sidekick) }

  render({ timeline: timelineWithSidekick(), art, defaultStep: 430 })
  expect(drawn).toEqual([])

  act(() => button('View').click())
  act(() => switchOf('Sidekicks')?.click())

  expect(drawn).toContain('carrying')
})

// it flies on from where it let go, as the view that is shown has it
test.each([
  ['game camera', 'game', {}],
  ['whole stage', 'stage', {}],
  ['blast zones', 'stage', { stage: true }],
] as const)('a sidekick lets go of its player in the view of the %s', (_, defaultCamera, overlays) => {
  const drawn: SidekickDrawing[] = []

  const art = {
    drawPlayer: () => {},
    drawSidekick: (_ctx: unknown, sidekick: SidekickDrawing) => void drawn.push(sidekick),
  }

  render({
    timeline: { ...timelineWithSidekick(), stage: stageWithBlastZones },
    art,
    defaultCamera,
    defaultOverlays: { sidekicks: true, ...overlays },
    defaultStep: 450,
  })

  const [, , , , x = 0, y = 0] = drawn.at(-1)?.matrix ?? []

  expect(drawn.at(-1)?.state).toBe('waiting')
  expect(Math.hypot(x - 1800, y + 700)).toBeLessThan(40)
})

test('the canvas follows the screen to a new pixel ratio', () => {
  const queries: Array<{ media: string; onChange: () => void }> = []
  const matchMediaBefore = window.matchMedia

  window.matchMedia = (media: string) => {
    const query = {
      media,
      addEventListener: (_: string, onChange: () => void) => queries.push({ media, onChange }),
      removeEventListener: () => {},
    }

    return query as unknown as MediaQueryList
  }

  try {
    const { handle } = render()
    const canvas = handle.current?.getCanvas()

    expect(canvas?.width).toBe(640)

    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 })
    act(() => queries.at(-1)?.onChange())

    expect(canvas?.width).toBe(1280)
    expect(queries.at(-1)?.media).toBe('(resolution: 2dppx)')
  } finally {
    window.matchMedia = matchMediaBefore
    Reflect.deleteProperty(window, 'devicePixelRatio')
  }
})

test('art that arrives later draws the paused frame again when the adapter asks', () => {
  let isReady = false
  let redraw = () => {}
  const { art, players } = recordingArt({ isReady: () => isReady })

  art.subscribe = (callback) => {
    redraw = callback

    return () => {}
  }

  render({ art })

  const drawsBefore = players.length

  isReady = true
  act(() => redraw())

  expect(players.length).toBeGreaterThan(drawsBefore)
})

describe('the control bar', () => {
  test('marks each KO on the track in the colour of the player knocked out', () => {
    render({ players: [{ slot: 1, color: '#e5484d' }] })

    const ticks = [...container.querySelectorAll<HTMLElement>('.btv-track-ko')]

    expect(ticks.map((tick) => tick.style.background)).toEqual(['#e5484d'])
    expect(ticks[0]?.style.left).toBe(`${(400 / 625) * 100}%`)
  })

  test('goes to the next KO and back with a button too, as far as there are any', () => {
    const { handle } = render({ defaultStep: 10 })

    expect(button('Previous KO').getAttribute('aria-disabled')).toBe('true')
    act(() => button('Next KO').click())
    expect(stepOf(handle)).toBe(400 - 125)
    expect(button('Next KO').getAttribute('aria-disabled')).toBe('true')

    act(() => handle.current?.seek(500))
    act(() => button('Previous KO').click())
    expect(stepOf(handle)).toBe(400 - 125)
  })

  test("goes to the page's own stops where it has them, by button and by key", () => {
    const skipped: number[] = []

    const skip = {
      previousLabel: 'Previous opening',
      nextLabel: 'Next opening',
      hasPrevious: false,
      hasNext: true,
      onSkip: (direction: number) => skipped.push(direction),
    }

    const { handle, rerender } = render({ defaultStep: 10, skip })

    act(() => button('Next opening').click())
    act(() => button('Previous opening').click())
    button('Play').focus()
    press('p')
    expect(skipped).toEqual([1, -1])
    expect(stepOf(handle)).toBe(10)

    // after a click Space plays again, and a press by key stays where it was
    const next = button('Next opening')

    next.focus()
    act(() => next.click())
    expect(document.activeElement).toBe(next)

    act(() => {
      next.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    })

    expect(document.activeElement?.classList.contains('btv-play')).toBe(true)

    rerender({ skip: false })
    expect(container.querySelector('.btv-skips')).toBeNull()
  })

  test('N jumps to two seconds before the next KO, P back', () => {
    const { handle } = render({ defaultStep: 10 })

    button('Play').focus()
    press('n')

    expect(stepOf(handle)).toBe(400 - 125)

    press('n')

    expect(stepOf(handle)).toBe(400 - 125)

    act(() => handle.current?.seek(500))
    press('p')

    expect(stepOf(handle)).toBe(400 - 125)
  })

  test('draws the markers the page gives, the active one stronger', () => {
    render({
      markers: [
        { id: 'late', step: 500, color: '#3e8ed0', label: 'Late' },
        { id: 'early', step: 125 },
      ],
      activeMarker: 'late',
    })

    const ticks = [...container.querySelectorAll<HTMLElement>('.btv-track-marker')]

    expect(ticks.map((tick) => tick.style.left)).toEqual([`${(125 / 625) * 100}%`, `${(500 / 625) * 100}%`])
    expect(ticks.map((tick) => tick.dataset.active)).toEqual(['false', 'true'])
    expect(ticks[1]?.style.background).toBe('#3e8ed0')
  })

  function trackOf(): HTMLElement {
    const track = container.querySelector<HTMLElement>('[role="slider"]')

    if (!track) {
      throw new Error('no track')
    }

    let isCaptured = false

    track.setPointerCapture = () => {
      isCaptured = true
    }

    track.hasPointerCapture = () => isCaptured

    track.releasePointerCapture = () => {
      isCaptured = false
    }

    return track
  }

  function pointer(track: HTMLElement, type: string, clientX: number): void {
    act(() => {
      track.dispatchEvent(new PointerEvent(type, { clientX, button: 0, bubbles: true }))
    })
  }

  test('a press on a marker lands on it and tells the page, a press elsewhere only seeks', () => {
    const picked: string[] = []
    const { handle } = render({ markers: [{ id: 'one', step: 125 }], onMarkerSelect: (id) => picked.push(id) })
    const track = trackOf()

    // the track is 640 px wide, so step 125 sits at 128 px
    pointer(track, 'pointerdown', 132)

    expect(stepOf(handle)).toBe(125)
    expect(picked).toEqual(['one'])

    pointer(track, 'pointerup', 132)
    track.releasePointerCapture(1)
    pointer(track, 'pointerdown', 320)

    expect(stepOf(handle)).toBe(313)
    expect(picked).toEqual(['one'])
  })

  test('a shaky press stays on the marker, a drag leaves it', () => {
    const { handle } = render({ markers: [{ id: 'one', step: 125 }] })
    const track = trackOf()

    pointer(track, 'pointerdown', 132)
    pointer(track, 'pointermove', 135)

    expect(stepOf(handle)).toBe(125)

    pointer(track, 'pointermove', 160)

    expect(stepOf(handle)).toBe(156)

    pointer(track, 'pointermove', 130)

    expect(stepOf(handle)).toBe(127)
  })

  test('resting on a marker shows its time and label', () => {
    render({ markers: [{ id: 'one', step: 125, label: 'Big punish' }] })
    pointer(trackOf(), 'pointermove', 130)

    expect(container.querySelector('.btv-track-tip')?.textContent).toBe('0:02 · Big punish')
  })

  test('with markers, N and P move between them instead of the KOs, also with the controls off', () => {
    const picked: string[] = []

    const { handle } = render({
      controls: false,
      markers: [
        { id: 'one', step: 100 },
        { id: 'two', step: 450 },
        { id: 'outside', step: 900 },
      ],
      onMarkerSelect: (id) => picked.push(id),
    })

    act(() => {
      container.querySelector('canvas')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })

    pressOnWindow('n')
    pressOnWindow('n')
    pressOnWindow('n')

    expect(stepOf(handle)).toBe(450)

    pressOnWindow('p')

    expect(stepOf(handle)).toBe(100)
    expect(picked).toEqual(['one', 'two', 'one'])
  })

  test('P while playing just past a marker goes to the one before it', () => {
    const { handle } = render({
      markers: [
        { id: 'one', step: 100 },
        { id: 'two', step: 300 },
      ],
      defaultStep: 300,
      defaultPlaying: true,
    })

    runFrames(20)
    button('Pause').focus()
    press('p')

    expect(stepOf(handle)).toBe(100)

    act(() => handle.current?.seek(400))
    press('p')

    expect(stepOf(handle)).toBe(300)
  })

  test('the stage plays from a click, and the play button over it goes once it has started', async () => {
    const { handle } = render()

    expect(container.querySelector('.btv-start')).not.toBeNull()

    act(() => container.querySelector('canvas')?.click())
    runFrames(2)

    expect(stepOf(handle)).toBeGreaterThan(0)
    // on its way out, where a second press does nothing
    expect(container.querySelector<HTMLButtonElement>('button.btv-start')?.disabled).toBe(true)

    await act(() => Bun.sleep(200))

    expect(container.querySelector('.btv-start')).toBeNull()
  })

  test('the view menu holds the camera and closes on Escape', () => {
    const cameras: string[] = []

    render({ onCameraChange: (camera) => cameras.push(camera) })
    act(() => button('View').click())
    act(() => button('Whole stage').click())

    expect(cameras).toEqual(['stage'])
    expect(button('View').getAttribute('aria-expanded')).toBe('true')

    const toggle = container.querySelector<HTMLInputElement>('.btv-tile input')

    toggle?.focus()

    act(() => {
      toggle?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(button('View').getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(button('View'))
  })

  test('Escape closes the view menu with focus outside it', () => {
    render()
    act(() => button('View').click())

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })

    expect(button('View').getAttribute('aria-expanded')).toBe('false')
  })

  test('the track takes slider keys, even with the viewer keys off', () => {
    const { handle } = render({ keyboard: false })
    const track = container.querySelector<HTMLElement>('[role="slider"]')

    track?.focus()

    act(() => {
      track?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }))
    })

    expect(stepOf(handle)).toBe(timeline.endStep)

    act(() => {
      track?.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))
    })

    expect(stepOf(handle)).toBe(timeline.endStep - 10_000 / 16)
  })

  test('starting from the play button over the stage hands focus to the bar', () => {
    render()

    act(() => button('Play match').click())

    expect(document.activeElement).toBe(container.querySelector('.btv-play'))
  })

  test('a click on the stage that closes the View menu leaves playback alone', () => {
    const { handle } = render()
    const canvas = container.querySelector('canvas')

    act(() => button('View').click())

    act(() => {
      canvas?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
      canvas?.click()
    })

    runFrames(2)

    expect(button('View').getAttribute('aria-expanded')).toBe('false')
    expect(stepOf(handle)).toBe(0)
  })

  test('without its seek line the bar keeps the other controls', () => {
    render({ track: false })

    expect(container.querySelector('.btv-play')).not.toBeNull()
    expect(container.querySelector('[role="slider"]')).toBeNull()
  })

  test('with controls off the stage shows no play button and ignores clicks', () => {
    const { handle } = render({ controls: false })

    expect(container.querySelector('.btv-start')).toBeNull()

    act(() => container.querySelector('canvas')?.click())
    runFrames(2)

    expect(stepOf(handle)).toBe(0)
  })
})

describe('the page inside the frame', () => {
  // happy-dom lays nothing out and never calls a ResizeObserver, so the area under the stage is as tall as the test
  // says and resizes when the test says
  let underHeightPx = 0
  let observing: Array<{ callback: () => void; isWithPadding: boolean }> = []
  let rectBefore: HTMLElement['getBoundingClientRect']
  let observerBefore: typeof ResizeObserver

  beforeEach(() => {
    rectBefore = HTMLElement.prototype.getBoundingClientRect
    observerBefore = globalThis.ResizeObserver
    underHeightPx = 0
    observing = []

    HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
      const height = this.classList.contains('btv-under') ? underHeightPx : 360

      return DOMRect.fromRect({ width: 640, height })
    }

    globalThis.ResizeObserver = class {
      constructor(private readonly callback: () => void) {}

      observe(_: Element, options?: ResizeObserverOptions) {
        observing.push({ callback: this.callback, isWithPadding: options?.box === 'border-box' })
      }

      unobserve() {}

      disconnect() {
        observing = observing.filter(({ callback }) => callback !== this.callback)
      }
    } as unknown as typeof ResizeObserver
  })

  afterEach(() => {
    HTMLElement.prototype.getBoundingClientRect = rectBefore
    globalThis.ResizeObserver = observerBefore
  })

  const reserved = () => container.querySelector<HTMLElement>('.btv')?.style.getPropertyValue('--btv-reserved')

  // the browser tells of a padding that changed only to who asked for it
  function resizeUnder(heightPx: number, { isPadding = false } = {}): void {
    underHeightPx = heightPx

    act(() => {
      for (const { callback, isWithPadding } of observing) {
        if (isWithPadding || !isPadding) {
          callback()
        }
      }
    })
  }

  test('sits under the bar, and the stage knows how tall both are', () => {
    underHeightPx = 110
    render({ children: <p className="page-card">Big punish</p> })

    const page = container.querySelector('.btv-page')

    expect(page?.textContent).toBe('Big punish')
    expect(page?.previousElementSibling?.className).toBe('btv-controls')
    expect(reserved()).toBe('110px')
  })

  test('content that comes later, grows or goes is measured again', () => {
    underHeightPx = 48
    const { rerender } = render()

    expect(reserved()).toBe('48px')

    rerender({ children: <p>Big punish</p> })
    resizeUnder(110)

    expect(reserved()).toBe('110px')

    resizeUnder(160)

    expect(reserved()).toBe('160px')

    rerender({})
    resizeUnder(48)

    expect(reserved()).toBe('48px')
  })

  test('padding that comes with fullscreen is measured too', () => {
    underHeightPx = 48
    render()
    resizeUnder(104, { isPadding: true })

    expect(reserved()).toBe('104px')
  })

  test('with the controls off and no content, nothing is left under the stage', () => {
    render({ controls: false })

    const under = container.querySelector('.btv-under')

    expect(under && getComputedStyle(under).display).toBe('none')
    expect(reserved()).toBe('0px')
    expect(container.querySelector('.btv-under')?.childElementCount).toBe(0)
  })

  test('a field inside it keeps the keys typed into it', () => {
    const { handle } = render({ children: <input aria-label="Note" /> })
    const field = container.querySelector('input[aria-label="Note"]')

    if (!(field instanceof HTMLInputElement)) {
      throw new Error('no field')
    }

    field.focus()
    press('k')
    press('l')

    expect(stepOf(handle)).toBe(0)
    expect(button('Play')).toBeDefined()
  })

  test('a range, a date, a radio or a widget that handles a key keeps it; a checkbox passes the shortcuts on', () => {
    const { handle } = render({
      children: (
        <>
          <input type="range" aria-label="Zoom" />
          <input type="date" aria-label="Day" />
          <div role="tablist" tabIndex={0} onKeyDown={(event) => event.preventDefault()} />
          <input type="radio" aria-label="Lane" />
          <input type="checkbox" aria-label="Lanes" />
        </>
      ),
    })

    const focusOn = (selector: string) => {
      const element = container.querySelector<HTMLElement>(selector)

      if (!element) {
        throw new Error(`no ${selector}`)
      }

      element.focus()
    }

    for (const selector of ['input[type="range"]', 'input[type="date"]', '[role="tablist"]', 'input[type="radio"]']) {
      focusOn(selector)
      press('ArrowRight')
    }

    expect(stepOf(handle)).toBe(0)

    focusOn('input[type="checkbox"]')
    press('ArrowRight')

    expect(stepOf(handle)).toBeGreaterThan(0)
  })

  test('a key the page blocks outside the viewer still reaches the viewer, also from its own content', () => {
    const { handle } = render({ children: <button type="button">Next lane</button> })
    const blockScroll = (event: KeyboardEvent) => event.preventDefault()

    document.addEventListener('keydown', blockScroll, { capture: true })

    try {
      button('Play').focus()
      press('ArrowRight')

      const afterBar = stepOf(handle) ?? 0

      expect(afterBar).toBeGreaterThan(0)

      button('Next lane').focus()
      press('ArrowRight')

      expect(stepOf(handle)).toBeGreaterThan(afterBar)
    } finally {
      document.removeEventListener('keydown', blockScroll, { capture: true })
    }
  })

  test('a plain listener inside the content that handles a key keeps it', () => {
    const { handle } = render({ children: <div className="plain-widget" role="listbox" tabIndex={0} /> })
    const widget = container.querySelector<HTMLElement>('.plain-widget')

    widget?.addEventListener('keydown', (event) => event.preventDefault())
    widget?.focus()
    press('ArrowRight')

    expect(stepOf(handle)).toBe(0)
  })

  test('a widget inside it keeps a key the page also blocks on the document', () => {
    const { handle } = render({
      children: <div className="tabs" role="tablist" tabIndex={0} onKeyDown={(event) => event.preventDefault()} />,
    })

    const blockScroll = (event: KeyboardEvent) => event.preventDefault()

    document.addEventListener('keydown', blockScroll, { capture: true })

    try {
      container.querySelector<HTMLElement>('.tabs')?.focus()
      press('ArrowRight')

      expect(stepOf(handle)).toBe(0)
    } finally {
      document.removeEventListener('keydown', blockScroll, { capture: true })
    }
  })

  test('with nothing focused the keys go to the viewer until a click on the rest of the page', () => {
    const { handle } = render()
    const outside = document.createElement('p')

    document.body.append(outside)

    const click = (element: Element | null) => {
      act(() => void element?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
    }

    click(container.querySelector('canvas'))
    pressOnWindow('.')
    expect(stepOf(handle)).toBe(1)

    click(outside)
    pressOnWindow('.')
    expect(stepOf(handle)).toBe(1)

    outside.remove()
  })

  test('a viewer inside another one takes its keys alone', () => {
    const inner = createRef<ReplayViewerHandle>()

    const { handle: outer } = render({
      children: (
        <div className="inner">
          <MatchPlayer ref={inner} timeline={timeline} art={defaultArt} players={[]} />
        </div>
      ),
    })

    container.querySelector<HTMLButtonElement>('.inner .btv-play')?.focus()
    press('ArrowRight')

    expect(stepOf(inner)).toBe(1)
    expect(stepOf(outer)).toBe(0)
  })
})

describe('fullscreen', () => {
  let shown: Element | null = null
  let isTimed = false

  const show = (element: Element) => {
    shown = element
  }

  // happy-dom has no fullscreen, so the test's own takes any element that asks
  beforeEach(() => {
    shown = null
    isTimed = false
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => shown })

    HTMLElement.prototype.requestFullscreen = function (this: HTMLElement) {
      show(this)
      document.dispatchEvent(new Event('fullscreenchange'))

      return Promise.resolve()
    }
  })

  afterEach(() => {
    if (isTimed) {
      jest.useRealTimers()
    }

    Reflect.deleteProperty(document, 'fullscreenEnabled')
    Reflect.deleteProperty(document, 'fullscreenElement')
    Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen')
  })

  const isIdle = () => container.querySelector<HTMLElement>('.btv')?.dataset.idle === 'true'

  function openPlaying(): void {
    jest.useFakeTimers()
    isTimed = true
    render()
    act(() => button('Fullscreen').click())
    act(() => button('Play').click())
  }

  const wait = (ms: number) => {
    act(() => {
      jest.advanceTimersByTime(ms)
    })
  }

  function movePointer(screenX: number): void {
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { screenX, screenY: 10 }))
    })
  }

  test('the controls go once nothing is touched for a moment, and a move or a key brings them back', () => {
    openPlaying()
    expect(isIdle()).toBe(false)

    wait(IDLE_MS)
    expect(isIdle()).toBe(true)

    movePointer(5)
    expect(isIdle()).toBe(false)

    wait(IDLE_MS)
    movePointer(5)
    expect(isIdle()).toBe(true)

    pressOnWindow('Shift')
    expect(isIdle()).toBe(false)
  })

  test('the controls stay while it is paused or the View menu is open', () => {
    openPlaying()
    act(() => button('View').click())
    wait(IDLE_MS * 2)
    expect(isIdle()).toBe(false)

    act(() => button('View').click())
    act(() => button('Pause').click())
    wait(IDLE_MS * 2)
    expect(isIdle()).toBe(false)
  })

  test('on the page they never go', () => {
    jest.useFakeTimers()
    isTimed = true
    render()
    act(() => button('Play').click())
    wait(IDLE_MS * 2)

    expect(isIdle()).toBe(false)
  })

  // the viewer's styles without the :fullscreen that happy-dom can't match
  function styleFullscreen(): void {
    const styles = document.createElement('style')

    styles.textContent = VIEWER_CSS.replaceAll('.btv:fullscreen', '.btv')
    container.append(styles)
  }

  // what a finger on a button reaches: the button, or the canvas behind it while the bar takes nothing
  function under(control: HTMLElement): HTMLElement {
    const bar = control.closest('.btv-controls')
    const canvas = container.querySelector('canvas')

    if (!bar || !canvas) {
      throw new Error('no bar over a stage')
    }

    return getComputedStyle(bar).pointerEvents === 'none' ? canvas : control
  }

  // each event goes to what lies there by then, as the browser does it
  function tap(control: HTMLElement, events = ['pointerdown', 'pointerup', 'click']): void {
    for (const type of events) {
      act(() => {
        under(control).dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'touch' }))
      })
    }
  }

  test('a finger where a button was brings the controls back and presses nothing', () => {
    openPlaying()
    styleFullscreen()
    wait(IDLE_MS)
    tap(button('Pause'))

    expect(isIdle()).toBe(false)
    expect(button('Pause')).toBeDefined()

    tap(button('Pause'))
    expect(button('Play')).toBeDefined()
  })

  test('the controls work again after a press that ends without a click', () => {
    openPlaying()
    styleFullscreen()
    wait(IDLE_MS)
    tap(button('Pause'), ['pointerdown', 'pointercancel'])
    expect(under(button('Pause'))).toBe(button('Pause'))

    wait(IDLE_MS)
    tap(button('Pause'), ['pointerdown', 'pointerup'])
    wait(500)
    expect(under(button('Pause'))).toBe(button('Pause'))
  })

  test('the View menu may be as tall as the screen above the bar', () => {
    openPlaying()
    styleFullscreen()
    act(() => button('View').click())

    const panel = container.querySelector('.btv-menu-panel')

    expect(panel && getComputedStyle(panel).maxHeight).toContain(`${window.innerHeight}px`)
  })

  test('the bar over the stage takes its colours from the page', () => {
    render()
    styleFullscreen()
    container.querySelector<HTMLElement>('.btv')?.style.setProperty('--btv-background', '#010203')

    const bar = container.querySelector('.btv-under')

    expect(bar && getComputedStyle(bar).backgroundImage).toContain('#010203')
  })

  test('the input display stays on the screen when nothing lies under the stage', () => {
    render({ defaultOverlays: { inputs: true } })
    styleFullscreen()

    const inputs = container.querySelector('.btv-inputs')

    // happy-dom lays nothing out, so the bar takes no height here
    expect(inputs && getComputedStyle(inputs).bottom).toBe('0px')
  })

  test('scrolling the page content keeps the controls', () => {
    openPlaying()

    for (const type of ['wheel', 'touchmove']) {
      wait(IDLE_MS)
      expect(isIdle()).toBe(true)

      act(() => {
        container.querySelector('.btv')?.dispatchEvent(new Event(type, { bubbles: true }))
      })

      expect(isIdle()).toBe(false)
    }
  })
})

describe('a stand-in for the art', () => {
  // resolves when the test says the art has arrived
  function lateArt() {
    let arrive: () => void = () => undefined

    const preload = () =>
      new Promise<void>((resolve) => {
        arrive = resolve
      })

    return { ...recordingArt({ preload }), arrive: () => act(async () => arrive()) }
  }

  const noteText = () => container.querySelector('.btv-bar-note')?.textContent ?? null
  const noteFor = (state: string) => (state === 'ready' ? undefined : { copy: 'Drawing the legends' })

  test("draws the menu's pictures again once the art takes over", async () => {
    const real = lateArt()

    render({ art: real.art, standIn: recordingArt().art })
    act(() => button('View').click())
    await act(() => Bun.sleep(20))
    await real.arrive()
    runFrames(1)

    const { length: before } = real.players

    await act(() => Bun.sleep(250))

    // two cameras and the overlays, each with a player at least, though no frame of the stage was drawn
    expect(real.players.length - before).toBeGreaterThan(container.querySelectorAll('.btv-tile').length)
  })

  test('plays the match while there is no art, and the art takes over where the match is', async () => {
    const standIn = recordingArt()
    const real = lateArt()
    const states: string[] = []
    const onArtStateChange = (state: string) => states.push(state)
    const { handle, rerender } = render({ art: undefined, standIn: standIn.art, noteFor, onArtStateChange })
    const first = handle.current

    expect(noteText()).toBe('Drawing the legends')
    expect(standIn.players.length).toBeGreaterThan(0)

    act(() => handle.current?.seek(300))
    act(() => handle.current?.play())

    rerender({ art: real.art, standIn: standIn.art, noteFor, onArtStateChange })
    runFrames(3)

    // still the stand-in, and the clock runs on
    expect(real.players).toHaveLength(0)
    expect(stepOf(handle)).toBeGreaterThan(300)

    await real.arrive()
    runFrames(2)

    expect(real.players.length).toBeGreaterThan(0)
    expect(noteText()).toBeNull()
    expect(handle.current).toBe(first)
    expect(stepOf(handle)).toBeGreaterThan(300)
    expect(button('Pause')).toBeDefined()
    expect(states).toEqual(['loading', 'ready'])
  })

  test('art that is loaded again takes over a match the stand-in never stopped playing', async () => {
    const standIn = recordingArt()
    const failing = recordingArt({ preload: () => Promise.reject(new Error('art server down')) })
    const again = lateArt()
    const options = { standIn: standIn.art, waitsForArt: true, noteFor, onError: () => {} }
    const { handle, rerender } = render({ ...options, art: failing.art })

    await act(() => Bun.sleep(0))
    act(() => handle.current?.play())
    runFrames(2)

    const stepBefore = stepOf(handle) ?? 0

    rerender({ ...options, art: again.art })
    standIn.players.length = 0
    runFrames(3)

    expect(standIn.players.length).toBeGreaterThan(0)
    expect(noteText()).toBe('Drawing the legends')
    expect(stepOf(handle)).toBeGreaterThan(stepBefore)
  })

  test('lays no second picture over the match when the art takes it over', async () => {
    const real = lateArt()
    const standIn = recordingArt().art
    const { rerender } = render({ art: undefined, standIn, noteFor })

    rerender({ art: real.art, standIn, noteFor })
    await real.arrive()

    // a frozen frame over a match that keeps moving shows everything twice while the camera moves
    expect(container.querySelectorAll('.btv-stage canvas')).toHaveLength(1)
  })

  test('tells art that takes the match over from portraits, before it draws, so it can fade in over them', async () => {
    const real = lateArt()
    const calls: string[] = []
    const drawPlayer = real.art.drawPlayer
    const standIn = recordingArt().art
    const { rerender } = render({ art: undefined, standIn, noteFor })

    const art: ViewerArt = {
      ...real.art,
      takeOver: () => calls.push('take over'),
      drawPlayer: (ctx, player) => {
        calls.push('draw')

        return drawPlayer(ctx, player)
      },
    }

    rerender({ art, standIn, noteFor })
    await real.arrive()

    expect(calls.slice(0, 2)).toEqual(['take over', 'draw'])
    expect(calls.filter((call) => call === 'take over')).toHaveLength(1)
  })

  test('tells art that is there as the match opens nothing of a takeover, as no portrait was shown', async () => {
    const real = lateArt()
    let takeOvers = 0
    const art: ViewerArt = { ...real.art, takeOver: () => takeOvers++ }

    render({ art, standIn: recordingArt().art, waitsForArt: true, noteFor })
    await real.arrive()
    runFrames(2)

    expect(takeOvers).toBe(0)
  })

  describe('for a match that waits for its art', () => {
    const isClosed = () => container.querySelector('.btv-closed:not([data-leaving="true"])') !== null
    const startButton = () => container.querySelector<HTMLButtonElement>('button.btv-start')
    const rim = () => container.querySelector<SVGElement>('.btv-start-rim')
    const arcOffset = () => container.querySelector<SVGElement>('.btv-start-arc')?.style.strokeDashoffset

    const waiting = (more: Partial<MatchPlayerProps>): Partial<MatchPlayerProps> => ({
      standIn: recordingArt().art,
      waitsForArt: true,
      waitingStage: <p>who plays</p>,
      noteFor,
      ...more,
    })

    test('never plays it, and stays closed until it is there', async () => {
      const standIn = recordingArt()
      const real = lateArt()

      render(waiting({ art: real.art, standIn: standIn.art }))
      await act(() => Bun.sleep(30))

      expect(standIn.players).toHaveLength(0)
      expect(isClosed()).toBe(true)
      expect(container.querySelector('.btv-closed')?.textContent).toBe('who plays')
      // the stage says it, so the bar never changes its width for it
      expect(noteText()).toBeNull()

      await real.arrive()

      expect(real.players.length).toBeGreaterThan(0)
      expect(isClosed()).toBe(false)
      expect(startButton()).not.toBeNull()
    })

    test('remembers that play was pressed, and stands still until then', async () => {
      const real = lateArt()
      const { handle } = render(waiting({ art: real.art }))
      const before = stepOf(handle) ?? 0

      act(() => startButton()?.click())
      runFrames(3)

      expect(stepOf(handle)).toBe(before)
      expect(startButton()?.getAttribute('aria-pressed')).toBe('true')

      await real.arrive()
      runFrames(3)

      expect(stepOf(handle)).toBeGreaterThan(before)
    })

    test('keeps its start button at the moment it opened at, until it plays or moves on', async () => {
      const real = lateArt()
      const { handle } = render(waiting({ art: real.art, defaultStep: 300 }))

      startButton()?.focus()
      await real.arrive()

      expect(isClosed()).toBe(false)
      expect(startButton()?.disabled).toBe(false)
      expect(document.activeElement).toBe(startButton())

      act(() => handle.current?.seek(310))
      await act(() => Bun.sleep(200))

      expect(startButton()).toBeNull()

      // and it does not come back with the moment
      act(() => handle.current?.seek(300))

      expect(startButton()).toBeNull()
    })

    test('survives a page that seeks to no number while it is closed', () => {
      const { handle } = render(waiting({ art: lateArt().art }))

      act(() => handle.current?.seek(Number.NaN))

      expect(isClosed()).toBe(true)
    })

    test('fills the rim of its button as the art loads, and turns it while nobody knows how much there is', () => {
      const real = lateArt()
      const { rerender } = render(waiting({ art: undefined }))

      expect(rim()?.dataset.turning).toBe('true')

      rerender(waiting({ art: real.art, openingShare: 0 }))

      const empty = Number(arcOffset())

      expect(rim()?.dataset.turning).toBe('false')

      rerender(waiting({ art: real.art, openingShare: 0.5 }))

      expect(Number(arcOffset())).toBeLessThan(empty)
      expect(Number(arcOffset())).toBeGreaterThan(0)
    })

    test('opens with portraits once its art has failed', async () => {
      const standIn = recordingArt()
      const failing = recordingArt({ preload: () => Promise.reject(new Error('art server down')) })

      render(waiting({ art: failing.art, standIn: standIn.art, onError: () => {} }))
      await act(() => Bun.sleep(0))

      expect(isClosed()).toBe(false)
      expect(standIn.players.length).toBeGreaterThan(0)
    })

    test('opens with portraits once there is no art to wait for any more', () => {
      const standIn = recordingArt().art
      const { rerender } = render(waiting({ art: undefined, standIn }))

      expect(isClosed()).toBe(true)

      rerender(waiting({ art: undefined, standIn, waitsForArt: false }))

      expect(isClosed()).toBe(false)
    })

    test('stays closed while the moment it opens at is not whole yet', async () => {
      const real = recordingArt()
      let isWhole = false
      let redraw = () => {}

      const art: ViewerArt = {
        ...real.art,
        drawPlayer: () => isWhole,
        subscribe: (onChange) => {
          redraw = onChange

          return () => {}
        },
      }

      render(waiting({ art }))
      await act(() => Bun.sleep(0))

      expect(isClosed()).toBe(true)

      isWhole = true
      act(() => redraw())

      expect(isClosed()).toBe(false)

      // a sheet that is late later on holds the clock, and leaves the match open
      isWhole = false
      act(() => redraw())

      expect(isClosed()).toBe(false)
    })
  })

  test('draws pictures of a moment before the art is there', () => {
    const standIn = recordingArt()
    const { handle } = render({ art: undefined, standIn: standIn.art })
    const canvas = document.createElement('canvas')

    canvas.width = 320
    canvas.height = 180
    standIn.players.length = 0

    expect(handle.current?.drawStill(canvas, { step: 200 })).toBe(true)
    expect(standIn.players.map((player) => player.step)).toContain(200)
  })

  test('a picture drawn while the map or a portrait is still on its way is one to draw again', () => {
    let arePicturesComing = true
    const standIn: ViewerArt = { ...recordingArt().art, arePicturesComing: () => arePicturesComing }
    const { handle } = render({ art: undefined, standIn })
    const canvas = document.createElement('canvas')

    canvas.width = 320
    canvas.height = 180

    expect(handle.current?.drawStill(canvas, { step: 200 })).toBe(false)

    arePicturesComing = false

    expect(handle.current?.drawStill(canvas, { step: 200 })).toBe(true)
  })

  test('a frame of a clip is never held for a map or a portrait that is slow', () => {
    const standIn: ViewerArt = { ...recordingArt().art, arePicturesComing: () => true }
    const { handle } = render({ art: undefined, standIn })
    const canvas = document.createElement('canvas')

    canvas.width = 320
    canvas.height = 180

    expect(handle.current?.drawStill(canvas, { step: 200, isMoving: true })).toBe(true)
  })

  test('keeps playing when the art fails, and says what the page gives it to say', async () => {
    const standIn = recordingArt()
    const failing = recordingArt({ preload: () => Promise.reject(new Error('art server down')) })
    const said = (state: string) => ({ copy: state === 'failed' ? 'No art' : 'Loading' })

    render({ art: failing.art, standIn: standIn.art, noteFor: said, onError: () => {} })
    await act(() => Bun.sleep(0))

    expect(noteText()).toBe('No art')
    expect(button('Play').disabled).toBe(false)
  })

  test('keeps the map picture under the players until the level itself is drawn', async () => {
    const standIn = recordingArt()
    const listeners = new Set<() => void>()
    let isLevelDrawn = false

    const slowLevel: ViewerArt = {
      ...standIn.art,
      hasStage: () => isLevelDrawn,
      subscribe: (redraw) => {
        listeners.add(redraw)

        return () => listeners.delete(redraw)
      },
    }

    render({ art: undefined, standIn: slowLevel, mapPictureUrl: 'https://site.test/maps/a.webp' })
    await act(() => Bun.sleep(0))
    runFrames(2)

    const canvas = container.querySelector<HTMLCanvasElement>('.btv-canvas')

    expect(standIn.players.length).toBeGreaterThan(0)
    expect(canvas?.style.backgroundImage).toContain('https://site.test/maps/a.webp')
    // nothing of the picture lies in the stage, where it would be painted over the match and take its presses
    expect(container.querySelector('.btv-stage .btv-state-picture')).toBeNull()

    isLevelDrawn = true
    act(() => listeners.forEach((redraw) => redraw()))

    expect(canvas?.style.backgroundImage).toBe('')
  })

  test('says it on the stage for a viewer without its bar', async () => {
    const standIn = recordingArt()

    render({ art: undefined, standIn: standIn.art, noteFor, controls: false })
    await act(() => Bun.sleep(0))

    expect(container.querySelector('.btv-note')?.textContent).toBe('Drawing the legends')
    expect(noteText()).toBeNull()
  })
})

describe('the public viewer', () => {
  const lineupMatch: ReplayMatchInput = {
    mapName: 'Shadowscar Landing',
    queue: 'ranked',
    isRanked: true,
    hasTeams: false,
    durationMs: 10_000,
    players: [
      { slot: 1, side: 1, name: 'Silk', legendDisplayName: 'Jaeyun' },
      { slot: 2, side: 2, name: 'Bread', legendDisplayName: 'Wu Shang' },
    ],
  }

  const fetchBefore = globalThis.fetch
  let asked: string[] = []

  function answerWith(respond: (url: string) => Response | Promise<Response>): void {
    asked = []

    globalThis.fetch = Object.assign(
      async (input: RequestInfo | URL) => {
        const url = String(input)

        asked.push(url)

        return respond(url)
      },
      { preconnect: fetchBefore.preconnect },
    )
  }

  afterEach(() => {
    globalThis.fetch = fetchBefore
  })

  async function show(props: ComponentProps<typeof ReplayViewer>): Promise<void> {
    if (!root) {
      container = document.createElement('div')
      document.body.append(container)
      root = createRoot(container)
    }

    await act(async () => {
      root?.render(<ReplayViewer {...props} />)
      await Bun.sleep(0)
    })
  }

  const statusText = () => {
    const statuses = [...container.querySelectorAll('[role="status"]')]

    // what fades out over the match is no longer read
    return statuses.find((status) => !status.closest('[aria-hidden="true"]'))?.textContent ?? ''
  }

  const stageStyle = () => container.querySelector<HTMLElement>('.btv-stage')?.style.aspectRatio

  test('a replay still drawing shows who plays and asks nothing without src', async () => {
    answerWith(() => Response.json({}))

    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch } })

    expect(statusText()).toBe('Drawing the match')
    expect(container.textContent).toContain('Silk')
    expect(container.textContent).toContain('Wu Shang')
    expect(container.textContent).toContain('Ranked 1v1 · Shadowscar Landing · 0:10')
    expect(asked).toEqual([])
  })

  test('a page without the seek line has none while the match is drawn either', async () => {
    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch }, track: false })

    expect(container.querySelector('.btv-controls')).not.toBeNull()
    expect(container.querySelector('.btv-track')).toBeNull()
  })

  test('a line of the page stands in the control bar, before the match plays and after', async () => {
    answerWith(() => new Promise<Response>(() => {}))

    const track = <i id="page-line" />
    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }
    const linesInBar = () => container.querySelectorAll('.btv-controls .btv-seek #page-line')

    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch }, track })
    expect(linesInBar()).toHaveLength(1)
    expect(container.querySelector('.btv-track')).toBeNull()

    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art }, track })
    expect(button('Play').disabled).toBe(false)
    expect(linesInBar()).toHaveLength(1)
    expect(container.querySelector('.btv-track')).toBeNull()
  })

  test('a key the line of the page used leaves the replay alone, and any other does not', async () => {
    answerWith(() => new Promise<Response>(() => {}))

    const steps: number[] = []
    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }

    const usesArrows = (event: { key: string; preventDefault: () => void }) =>
      event.key === 'ArrowRight' && event.preventDefault()

    const track = <button id="page-mark" type="button" onKeyDown={usesArrows} />

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art },
      track,
      onStepChange: (step) => steps.push(step),
    })

    const mark = container.querySelector<HTMLElement>('#page-mark')

    const pressOnMark = (key: string) =>
      act(async () => {
        mark?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      })

    mark?.focus()
    await pressOnMark('ArrowRight')
    expect(steps).toEqual([])

    await pressOnMark('.')
    expect(steps).toHaveLength(1)
  })

  test('nor when its art failed to load, which leaves the match playing', async () => {
    answerWith(() => new Response('', { status: 500 }))

    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }

    const replay: ReplayAnswer = { state: 'ready', id: 'a', match: lineupMatch, timeline, art }

    await show({ replay, track: false, onError: () => {} })
    await act(() => Bun.sleep(5))

    expect(statusText()).toContain("Legends didn't load")
    expect(button('Play').disabled).toBe(false)
    expect(container.querySelector('.btv-controls')).not.toBeNull()
    expect(container.querySelector('.btv-track')).toBeNull()
  })

  test('names show in the colours the page gives, the viewer colours for the rest', async () => {
    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch }, playerColors: { 1: '#3987e5' } })

    const players = [...container.querySelectorAll<HTMLElement>('.btv-lineup-player')]
    const colors = players.map((player) => player.style.getPropertyValue('--btv-player'))

    expect(colors).toEqual(['#3987e5', slotColor(2)])
  })

  test('a ready replay draws the KO ticks and input names in the colours the page gives', async () => {
    // the art never answers, so the player stays up with its bar
    answerWith(() => new Promise<Response>(() => {}))

    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }
    const replay: ReplayAnswer = { state: 'ready', id: 'a', match: lineupMatch, timeline, art }
    const handle = createRef<ReplayViewerHandle>()
    const overlays = { inputs: true }

    await show({ replay, ref: handle, playerColors: { 1: '#3987e5' }, defaultOverlays: overlays })

    const tick = container.querySelector<HTMLElement>('.btv-track-ko')
    const names = [...container.querySelectorAll<HTMLElement>('.btv-input-name')].map((name) => name.style.color)

    expect(tick?.style.background).toBe('#3987e5')
    expect(names).toEqual(['#3987e5', slotColor(2)])

    act(() => handle.current?.seek(300))

    // the same colours in a new object keep the match where it is
    await show({ replay, ref: handle, playerColors: { 1: '#3987e5' }, defaultOverlays: overlays })

    expect(handle.current?.getStep()).toBe(300)
  })

  test('a replay with its timeline waits for its art to be drawn, with who plays on the stage', async () => {
    const handle = createRef<ReplayViewerHandle>()
    const states: string[] = []
    const drawing: ReplayAnswer = { state: 'drawing', id: 'a', match: lineupMatch, timeline }

    await show({ replay: drawing, ref: handle, onArtStateChange: (state) => states.push(state) })
    await act(() => Bun.sleep(5))

    expect(statusText()).toBe('Drawing legends')
    expect(container.querySelectorAll('.btv-lineup-player').length).toBe(2)
    expect(container.querySelector('.btv-hud')).toBeNull()
    expect(button('Play').disabled).toBe(false)
    expect(states).toEqual(['loading'])

    act(() => handle.current?.seek(300))

    // the route answers with a fresh copy of the timeline each time, which never starts the match again
    await show({ replay: { ...drawing, timeline: viewerTimeline() }, ref: handle })

    expect(handle.current?.getStep()).toBe(300)
  })

  test('a match whose art never comes plays too, and says its art is not coming', async () => {
    const states: string[] = []
    const replay: ReplayAnswer = { state: 'failed', id: 'a', reason: 'no-art', match: lineupMatch, timeline }

    await show({ replay, onArtStateChange: (state) => states.push(state) })
    await act(() => Bun.sleep(5))

    expect(statusText()).toBe('Portraits only')
    expect(button('Play').disabled).toBe(false)
    expect(states).toEqual(['failed'])
  })

  test('a replay still being read shows its map and holds its line back', async () => {
    const match = { ...lineupMatch, mapPictureUrl: 'https://art.test/sheets/map.webp' }

    await show({ replay: { state: 'parsing', id: 'a', match } })

    const picture = container.querySelector<HTMLElement>('.btv-state-picture')

    expect(picture?.style.backgroundImage).toContain('https://art.test/sheets/map.webp')
    expect(picture?.dataset.dimmed).toBe('false')
    expect(container.querySelector<HTMLElement>('.btv-state-line')?.dataset.late).toBe('true')
    expect(statusText()).toBe('Reading replay')
    expect(container.querySelector('.btv-bar-note')).toBeNull()
    expect(container.querySelectorAll('.btv-lineup-player').length).toBe(2)
    expect(button('Play').disabled).toBe(true)
  })

  test('a replay that never plays says why over who played, in a frame half as high and without a bar', async () => {
    await show({ replay: { state: 'failed', id: 'a', reason: 'no-timeline', match: lineupMatch } })

    expect(container.querySelector('.btv-controls')).toBeNull()
    expect(container.querySelector('button')).toBeNull()
    expect(statusText()).toBe("This match can't be played back.")
    expect(container.querySelectorAll('.btv-lineup-player').length).toBe(2)
    expect(container.querySelector<HTMLElement>('.btv-stage')?.dataset.compact).toBe('true')
    expect(stageStyle()).toStartWith(String((16 / 9) * 2))
    expect(container.querySelector('.btv-state-line button')).toBeNull()
  })

  test('try again where nothing can play yet hands the focus to the match once it is there', async () => {
    const failed: ReplayAnswer = { state: 'failed', id: 'a', reason: 'parse-failed', match: lineupMatch }

    answerWith(() => new Response('', { status: 404 }))
    await show({ replay: failed, onRetry: () => {} })
    button('Try again').focus()
    await act(async () => button('Try again').click())

    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch, timeline }, onRetry: () => {} })
    await act(() => Bun.sleep(5))

    expect(document.activeElement).toBe(button('Play'))
  })

  test('the focus stays with a reader who went elsewhere on the page meanwhile', async () => {
    const failed: ReplayAnswer = { state: 'failed', id: 'a', reason: 'parse-failed', match: lineupMatch }
    const elsewhere = document.createElement('button')

    document.body.append(elsewhere)
    await show({ replay: failed, onRetry: () => {} })
    await act(async () => button('Try again').click())
    elsewhere.focus()

    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch, timeline }, onRetry: () => {} })
    await act(() => Bun.sleep(5))

    expect(document.activeElement).toBe(elsewhere)
    elsewhere.remove()
  })

  test('src that is not found says so', async () => {
    answerWith(() => new Response('', { status: 404 }))

    await show({ src: '/replay/a' })

    expect(asked).toEqual(['/replay/a'])
    expect(statusText()).toBe('Replay not found.')
  })

  test('a failed replay the page can get again offers try again, which asks the page', async () => {
    let retries = 0

    const onRetry = () => {
      retries++
    }

    await show({ replay: { state: 'failed', id: 'a', reason: 'parse-failed', match: lineupMatch }, onRetry })

    expect(statusText()).toContain("Couldn't read this replay.")
    expect(button('Try again').className).toBe('btv-button btv-raised')
    // a failure that may pass keeps the frame's height, so trying again moves nothing
    expect(container.querySelector<HTMLElement>('.btv-stage')?.dataset.compact).toBe('false')

    await act(async () => button('Try again').click())

    expect(retries).toBe(1)
  })

  test('a replay that plays or is on its way offers no try again of the page', async () => {
    await show({ replay: { state: 'drawing', id: 'a', match: lineupMatch }, onRetry: () => {} })

    expect(container.querySelector('.btv-state-line button')).toBeNull()
  })

  test('src that breaks is reported, and try again asks again', async () => {
    const errors: Error[] = []

    answerWith(() => new Response('', { status: 500 }))

    await show({ src: '/replay/a', onError: (error) => errors.push(error) })

    expect(statusText()).toContain("Couldn't load this replay.")
    expect(errors.map((error) => error.message)).toEqual(['load the replay at /replay/a: HTTP 500'])

    answerWith(() => Response.json({ state: 'parsing', id: 'a' } satisfies ReplayAnswer))

    await act(async () => {
      button('Try again').click()
      await Bun.sleep(0)
    })

    expect(asked).toEqual(['/replay/a'])
    expect(statusText()).toBe('Reading replay')
  })

  test('a fresh copy of the replay it already plays changes nothing', async () => {
    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }

    const answer = (): ReplayAnswer => ({
      state: 'ready',
      id: 'a',
      match: lineupMatch,
      timeline: viewerTimeline(),
      art,
    })

    answerWith((url) => (url === '/replay/a' ? Response.json(answer()) : new Response('', { status: 500 })))

    await show({ src: '/replay/a', onError: () => {} })
    await act(() => Bun.sleep(5))

    // the page renders again with its own, newer copy of the answer
    await show({ src: '/replay/a', replay: answer(), onError: () => {} })
    await act(() => Bun.sleep(5))

    expect(asked).toEqual(['/replay/a', 'https://art.test/m.json'])
  })

  const pictured: ReplayMatchInput = {
    ...lineupMatch,
    mapPictureUrl: 'https://site.test/maps/shadowscar.webp',
    players: lineupMatch.players.map((player) => ({
      ...player,
      portraitUrl: `https://site.test/legends/${player.slot}.webp`,
    })),
  }

  const storedArt = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }
  const never = () => new Promise<Response>(() => {})
  const gone = () => new Response('', { status: 404 })
  const askedFor = (url: string) => asked.filter((one) => one === url).length

  test('art that comes while the match plays takes over a match that never stopped', async () => {
    const handle = createRef<ReplayViewerHandle>()
    const drawing: ReplayAnswer = { state: 'failed', id: 'a', reason: 'art-failed', match: pictured, timeline }

    answerWith((url) => (url === storedArt.manifestUrl ? never() : gone()))
    await show({ replay: drawing, ref: handle })
    act(() => handle.current?.seek(300))
    act(() => handle.current?.play())

    await show({ replay: { state: 'ready', id: 'a', match: pictured, timeline, art: storedArt }, ref: handle })
    runFrames(3)

    // no moment with the level alone, and the pictures the match already plays with are not loaded again
    expect(container.querySelector('.btv-bar-note')).not.toBeNull()
    expect(stepOf(handle)).toBeGreaterThan(300)
    expect(button('Pause')).toBeDefined()
    expect(askedFor('https://site.test/legends/1.webp')).toBe(1)
    expect(askedFor(pictured.mapPictureUrl ?? '')).toBe(1)
  })

  test('a screen reader hears what loads, not every number of it', async () => {
    const drawing: ReplayAnswer = { state: 'failed', id: 'a', reason: 'art-failed', match: lineupMatch, timeline }

    answerWith(never)
    await show({ replay: drawing })
    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt } })

    const share = container.querySelector('[role="status"] .btv-note-share')

    expect(share?.textContent).toContain('0%')
    expect(share?.getAttribute('aria-hidden')).toBe('true')
  })

  test('trying again after art that failed leaves the match playing', async () => {
    const handle = createRef<ReplayViewerHandle>()
    let answer: () => Response | Promise<Response> = () => new Response('', { status: 500 })

    answerWith(() => answer())

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt },
      ref: handle,
      onError: () => {},
    })

    await act(() => Bun.sleep(5))
    act(() => handle.current?.play())
    runFrames(2)

    const stepBefore = stepOf(handle) ?? 0

    answer = never
    await act(async () => button('Try again').click())
    runFrames(3)

    expect(statusText()).toContain('Loading legends')
    expect(stepOf(handle)).toBeGreaterThan(stepBefore)
  })

  test('trying again reads a manifest that arrived broken again', async () => {
    answerWith(() => new Response('{"format": 3, "pla', { status: 200 }))

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt },
      onError: () => {},
    })

    await act(() => Bun.sleep(5))

    expect(statusText()).toContain("Legends didn't load")

    await act(async () => {
      button('Try again').click()
      await Bun.sleep(5)
    })

    expect(askedFor(storedArt.manifestUrl)).toBe(2)
  })

  // art that loads and has no legend in it
  const emptyManifest = {
    format: 3,
    replay: 'a.replay',
    patch: '11.02',
    map: { id: 1, name: 'Shadowscar Landing', layout: 'maps/a.json' },
    animations: [],
    objectAnimations: [],
    start: { from: 0, to: 0 },
    sheetOrder: [],
    players: {},
    bytes: {},
  }

  const emptyMapFile = { format: 3, layout: { art: [] }, artAssets: {} }

  test('trying again for a legend, after art that was there at once, leaves the match playing', async () => {
    const handle = createRef<ReplayViewerHandle>()

    let answer: (url: string) => Response | Promise<Response> = (url) =>
      Response.json(url === storedArt.manifestUrl ? emptyManifest : emptyMapFile)

    answerWith((url) => answer(url))

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt },
      ref: handle,
      onError: () => {},
    })

    await act(() => Bun.sleep(5))
    act(() => handle.current?.play())
    runFrames(3)

    const stepBefore = stepOf(handle) ?? 0

    answer = never
    await act(async () => button('Try again').click())
    runFrames(3)

    // no moment with the level alone and no stopped clock: the portraits play on while the art is read again
    expect(stepOf(handle)).toBeGreaterThan(stepBefore)
    expect(statusText()).toContain('Loading legends')
    // the button went, and the keyboard stays in the viewer
    expect(document.activeElement).toBe(button('Pause'))
  })

  test('the next match plays on its own map, also when nothing in the answer tells the two apart', async () => {
    const artOf = (name: string) => ({ manifestUrl: `https://art.test/${name}.json`, baseUrl: 'https://art.test' })
    const mapOf = (name: string) => ({ ...emptyManifest.map, layout: `maps/${name}.json` })

    const manifests: Record<string, object> = {
      'https://art.test/first.json': { ...emptyManifest, map: mapOf('f1') },
      'https://art.test/second.json': { ...emptyManifest, map: mapOf('f2') },
    }

    const respond = (url: string) => Response.json(manifests[url] ?? emptyMapFile)

    answerWith(respond)
    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: artOf('first') } })
    await act(() => Bun.sleep(5))

    // read by what plays the match before its art, and by the art
    expect(askedFor('https://art.test/maps/f1.json')).toBe(2)

    answerWith(respond)
    await show({ replay: { state: 'ready', id: 'b', match: lineupMatch, timeline, art: artOf('second') } })
    await act(() => Bun.sleep(5))

    expect(askedFor('https://art.test/maps/f2.json')).toBe(2)
    expect(askedFor('https://art.test/maps/f1.json')).toBe(0)
  })

  test('players the art has nothing for keep their portrait, and the stage says so', async () => {
    const handle = createRef<ReplayViewerHandle>()

    answerWith((url) => Response.json(url === storedArt.manifestUrl ? emptyManifest : emptyMapFile))

    const portraitUrl = 'https://example.com/legend.png'
    const players = lineupMatch.players.map((player) => ({ ...player, portraitUrl }))

    await show({
      replay: { state: 'ready', id: 'a', match: { ...lineupMatch, players }, timeline, art: storedArt },
      ref: handle,
      onError: () => {},
    })

    await act(() => Bun.sleep(5))

    expect(container.querySelector<HTMLImageElement>('.btv-hud-portrait img')?.src).toBe(portraitUrl)

    act(() => handle.current?.play())
    runFrames(3)

    expect(statusText()).toContain("2 legends didn't load")
    // in the bar beside the time, as the raised button a page has for the one thing to press
    expect(button('Try again').className).toBe('btv-button btv-raised')
    expect(button('Try again').closest('.btv-controls')).not.toBeNull()
    expect(container.querySelector('.btv-note')).toBeNull()
    expect(stepOf(handle)).toBeGreaterThan(0)
  })

  test("the corner takes the head from the match's art, and the tile keeps the page's picture", async () => {
    const place = { x: 0.2, y: -0.1, width: 0.6, height: 0.9 }
    const portraits = { '1': { asset: 'sheets/aaaaaaaaaaaaaaaa.webp', ...place } }
    const tilePictureUrl = 'https://site.test/legends/kor.webp'
    const players = lineupMatch.players.map((player) => ({ ...player, tilePictureUrl }))
    const match = { ...lineupMatch, players }

    answerWith((url) => Response.json(url === storedArt.manifestUrl ? { ...emptyManifest, portraits } : emptyMapFile))

    const pictures = () =>
      [...container.querySelectorAll<HTMLImageElement>('.btv-hud-rows img')].map((image) => image.src)

    await show({ replay: { state: 'failed', id: 'a', reason: 'art-failed', match, timeline }, onError: () => {} })
    await act(() => Bun.sleep(5))

    expect(askedFor(tilePictureUrl)).toBeGreaterThan(0)
    expect(pictures()).toEqual([tilePictureUrl, tilePictureUrl])

    await show({ replay: { state: 'ready', id: 'a', match, timeline, art: storedArt }, onError: () => {} })
    await act(() => Bun.sleep(5))

    // the art has no head for the second player, who keeps what they had
    expect(pictures()).toEqual(['https://art.test/sheets/aaaaaaaaaaaaaaaa.webp', tilePictureUrl])

    await act(async () => {
      button('Try again').click()
    })

    expect(pictures()).toEqual(['https://art.test/sheets/aaaaaaaaaaaaaaaa.webp', tilePictureUrl])

    const nextArt = { ...storedArt, manifestUrl: 'https://art.test/next/manifest.json' }

    await show({ replay: { state: 'ready', id: 'b', match, timeline, art: nextArt }, onError: () => {} })

    // the next match never shows a head of the last one
    expect(pictures()).toEqual([tilePictureUrl, tilePictureUrl])
  })

  test('who plays is shown with the pictures of their tiles', async () => {
    const tilePictureUrl = 'https://site.test/legends/kor.webp'
    const portraitUrl = 'https://site.test/mine.webp'
    const players = lineupMatch.players.map((player) => ({ ...player, portraitUrl, tilePictureUrl }))

    await show({ replay: { state: 'parsing', id: 'a', match: { ...lineupMatch, players } } })

    expect(container.querySelector<HTMLImageElement>('.btv-lineup-portrait')?.src).toBe(tilePictureUrl)
    expect(container.querySelector('.btv-lineup-legend')).toBeNull()
  })

  test('the map picture stays until the level can be drawn', async () => {
    answerWith(never)
    await show({ replay: { state: 'ready', id: 'a', match: pictured, timeline, art: storedArt } })

    // the corner waits for the players
    expect(container.querySelector('.btv-hud')).toBeNull()

    const canvas = container.querySelector<HTMLCanvasElement>('.btv-stage > canvas')

    expect(canvas?.style.backgroundImage).toContain(pictured.mapPictureUrl ?? 'no picture')
  })

  test('a ready replay loads the art it names, and art that fails to load can be loaded again', async () => {
    const errors: Error[] = []
    const states: string[] = []

    answerWith(() => new Response('', { status: 500 }))

    const art = { manifestUrl: 'https://art.test/m.json', baseUrl: 'https://art.test' }
    const replay: ReplayAnswer = { state: 'ready', id: 'a', match: lineupMatch, timeline, art }

    await show({
      replay,
      onError: (error) => errors.push(error),
      onArtStateChange: (state) => states.push(state),
    })

    await act(() => Bun.sleep(5))

    expect(asked).toEqual(['https://art.test/m.json'])
    expect(statusText()).toContain("Legends didn't load")
    expect(errors).toHaveLength(1)
    expect(states).toEqual(['loading', 'failed'])

    await act(async () => {
      button('Try again').click()
      await Bun.sleep(5)
    })

    expect(asked).toEqual(['https://art.test/m.json', 'https://art.test/m.json'])
    expect(states).toEqual(['loading', 'failed', 'loading', 'failed'])
  })

  // an art store with one legend in it, player 1, whose first seconds load and whose rest waits for sendTheRest.
  // player 1 runs, in an animation only that rest can have
  // more is what else the manifest holds, such as the objects' art
  function legendStore(more: object = {}) {
    // a pack with no animation in it, as the art store writes one: "BHA3", no names, no animations
    const emptyPack = () => new Response(new Uint8Array([0x42, 0x48, 0x41, 0x33, 0, 0, 0, 0]))
    const paths = { group: 'art/11111111111111111111111111111111.json', start: 'anims/2222222222222222.bin' }
    const restPath = 'anims/3333333333333333.bin'
    let sendTheRest: (response: Response) => void = () => {}

    const theRest = new Promise<Response>((resolve) => {
      sendTheRest = resolve
    })

    const legend = { slot: 1, name: 'Tule', legend: { id: 3, name: 'Bodvar' }, art: [paths.group], startAnimations: [] }
    const look = { skin: 0, colorScheme: 0, weaponSkins: [] }

    const manifest = {
      ...emptyManifest,
      animations: [['a__Animation', 'Run']],
      players: { '1': { ...legend, look, start: paths.start, rest: restPath } },
      bytes: { [paths.group]: 50, [paths.start]: 50, [restPath]: 100 },
      ...more,
    }

    const files: Record<string, () => Response | Promise<Response>> = {
      [storedArt.manifestUrl]: () => Response.json(manifest),
      [`${storedArt.baseUrl}/${paths.group}`]: () =>
        Response.json({ format: 3, sheets: [], pieces: [], bones: {}, weapons: {} }),
      [`${storedArt.baseUrl}/${paths.start}`]: emptyPack,
      [`${storedArt.baseUrl}/${restPath}`]: () => theRest,
    }

    return { files, sendTheRest: () => sendTheRest(emptyPack()) }
  }

  test('trying again starts its percentage from nothing', async () => {
    const { files, sendTheRest } = legendStore()
    let respond = (url: string) => files[url]?.() ?? Response.json(emptyMapFile)

    answerWith((url) => respond(url))
    sendTheRest()

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt },
      onError: () => {},
    })

    await act(() => Bun.sleep(5))
    runFrames(2)

    // the art is there, and player 2 has none
    expect(statusText()).toContain("legend didn't load")

    respond = never
    await act(async () => button('Try again').click())

    expect(statusText()).toBe('Loading legends 0%')
  })

  // waits of these lengths are over at once, and any other takes as long as it says
  function skipWaitsOf(...skippedMs: number[]): Disposable {
    const real = globalThis.setTimeout

    const skipping = (run: () => void, ms?: number, ...rest: unknown[]) =>
      real(run, skippedMs.includes(ms ?? 0) ? 1 : ms, ...(rest as []))

    return spyOn(globalThis, 'setTimeout').mockImplementation(skipping as never)
  }

  const isClosed = () => container.querySelector('.btv-closed:not([data-leaving="true"])') !== null

  test('a match whose art stops arriving opens with portraits', async () => {
    answerWith(never)

    const ready: ReplayAnswer = { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt }

    await show({ replay: ready })
    await act(() => Bun.sleep(20))

    expect(isClosed()).toBe(true)

    // and what the portraits wait for their own pictures
    using _skipped = skipWaitsOf(12_000, 2500)

    await show({ replay: { ...ready, id: 'b' } })
    await act(() => Bun.sleep(20))

    expect(isClosed()).toBe(false)
    expect(statusText()).toBe('Loading legends 0%')
  })

  test('a match that is drawn for more than two minutes opens with portraits', async () => {
    const drawing: ReplayAnswer = { state: 'drawing', id: 'a', match: lineupMatch, timeline }

    await show({ replay: drawing })
    await act(() => Bun.sleep(20))

    expect(isClosed()).toBe(true)

    using _skipped = skipWaitsOf(2 * 60_000)

    await show({ replay: { ...drawing, id: 'b' } })
    await act(() => Bun.sleep(20))

    expect(isClosed()).toBe(false)
    expect(statusText()).toBe('Drawing legends, busy')
  })

  test('names the map once the legends are there and only the map is on its way', async () => {
    const { files, sendTheRest } = legendStore()

    // the portraits play the match first, as they do once the art takes a while
    answerWith((url) => files[url]?.() ?? never())
    sendTheRest()

    const drawing: ReplayAnswer = { state: 'drawing', id: 'a', match: lineupMatch, timeline }

    await show({ replay: drawing })
    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt } })
    await act(() => Bun.sleep(5))

    expect(statusText()).toBe('Loading the map')
  })

  test('a map that fails to load says so, and can be tried again', async () => {
    const { files, sendTheRest } = legendStore()
    const nobody = { ...timeline, positions: { ...timeline.positions, slots: [] } }

    answerWith((url) => files[url]?.() ?? new Response('', { status: 404 }))
    sendTheRest()

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline: nobody, art: storedArt },
      onError: () => {},
    })

    await act(() => Bun.sleep(5))

    expect(statusText()).toContain("Some art didn't load")
    expect(button('Try again')).not.toBeNull()
  })

  test('a match that begins with a legend still waiting for their art keeps the loading note', async () => {
    const { files } = legendStore()
    const onlyFirst = timeline.positions.slots.filter((slot) => slot.slot === 1)
    const alone = { ...timeline, positions: { ...timeline.positions, slots: onlyFirst } }

    answerWith((url) => files[url]?.() ?? Response.json(emptyMapFile))
    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline: alone, art: storedArt } })
    await act(() => Bun.sleep(5))
    act(() => runFrames(2))

    expect(statusText()).toStartWith('Loading legends')
  })

  test("a load that stops short of art that is no player's says so, and can be tried again", async () => {
    const lostPath = 'anims/4444444444444444.bin'
    const objects = { art: [], start: 'anims/2222222222222222.bin', rest: lostPath, startAnimations: [] }
    const { files, sendTheRest } = legendStore({ objects })
    const nobody = { ...timeline, positions: { ...timeline.positions, slots: [] } }

    files[`${storedArt.baseUrl}/${lostPath}`] = () => new Response('', { status: 404 })
    answerWith((url) => files[url]?.() ?? Response.json(emptyMapFile))
    sendTheRest()

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline: nobody, art: storedArt },
      onError: () => {},
    })

    await act(() => Bun.sleep(5))
    runFrames(2)

    expect(statusText()).toContain("Some art didn't load")
    expect(button('Try again')).not.toBeNull()
  })

  test('the next match starts without what the last one said of its legends', async () => {
    const nobody = { ...timeline, positions: { ...timeline.positions, slots: [] } }

    answerWith((url) => Response.json(url === storedArt.manifestUrl ? emptyManifest : emptyMapFile))
    await show({ replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt }, onError: () => {} })
    await act(() => Bun.sleep(5))
    runFrames(2)

    expect(statusText()).toContain("2 legends didn't load")

    // a match that shows nobody yet has nobody to say it of
    await show({ replay: { state: 'ready', id: 'b', match: lineupMatch, timeline: nobody, art: storedArt } })
    await act(() => Bun.sleep(5))
    runFrames(2)

    expect(statusText()).toBe('')
  })

  test('a picture of a moment is not whole before the match can open', async () => {
    const handle = createRef<ReplayViewerHandle>()
    const canvas = document.createElement('canvas')
    const { files, sendTheRest } = legendStore()

    canvas.width = 320
    canvas.height = 180
    answerWith((url) => files[url]?.() ?? Response.json(emptyMapFile))

    await show({
      replay: { state: 'ready', id: 'a', match: lineupMatch, timeline, art: storedArt },
      ref: handle,
      onError: () => {},
    })

    await act(() => Bun.sleep(5))

    const isWholeBefore = handle.current?.drawStill(canvas, { step: 10 })

    sendTheRest()
    await act(() => Bun.sleep(5))

    expect(isWholeBefore).toBe(false)
    // art that never comes leaves a picture that is as whole as it gets
    expect(handle.current?.drawStill(canvas, { step: 10 })).toBe(true)
  })
})

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import type { ArtAdapter } from '@brawltome/match-drawing'
import { fakeContext, viewerTimeline } from '@brawltome/match-drawing/testing'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, createRef } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { MatchPlayerProps, ReplayViewerHandle } from '../src/player/MatchPlayer'
import { MatchPlayer } from '../src/player/MatchPlayer'
import { ReplayViewer } from '../src/ReplayViewer'
import type { Stretch } from '../src/video/stretch'

// a match of 625 steps, 16 ms each
const timeline = viewerTimeline()

const players = [
  { slot: 1, name: 'Alpha' },
  { slot: 2, name: 'Bravo' },
]

const art: ArtAdapter = { drawPlayer: () => isArtThere }

const swappedGlobals = [
  'IS_REACT_ACT_ENVIRONMENT',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'VideoEncoder',
  'VideoFrame',
  'Path2D',
] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>
let root: Root
let container: HTMLElement
let isSupported: boolean
let isBroken: boolean
// the encoder's queue is full until then, and it doesn't say when it no longer is
let isFullUntil: number
// the last frames only end when the encoder is closed
let isFlushEndless: boolean
let isFlushing: boolean
let isArtThere: boolean
let encodedFrames: number
// the bitrate of each encoder there was
let bitrates: number[]
// a frame's bytes for each bit a second it was given
let bytesPerBit: number
// or for the first, second or third time a video is made
let bytesPerFrame: ((attempt: number) => number) | undefined
let downloads: string[]
let putPageBack: () => void

class FakeVideoFrame {
  timestamp: number

  constructor(_: unknown, { timestamp }: { timestamp: number }) {
    this.timestamp = timestamp
  }

  close(): void {}
}

type FakeOutput = (chunk: unknown, metadata: { decoderConfig: { description: Uint8Array } }) => void

// hands every frame back as one byte, or as many as the bitrate makes it
class FakeVideoEncoder {
  static isConfigSupported = async () => ({ supported: isSupported })

  state = 'configured'
  output: FakeOutput

  constructor({ output }: { output: FakeOutput }) {
    this.output = output
  }

  get encodeQueueSize(): number {
    return performance.now() < isFullUntil ? 100 : 0
  }

  addEventListener(): void {}

  configure({ bitrate }: { bitrate: number }): void {
    bitrates.push(bitrate)
  }

  encode({ timestamp }: FakeVideoFrame, { keyFrame }: { keyFrame: boolean }): void {
    if (isBroken) {
      throw new Error('no room to encode')
    }

    encodedFrames += 1

    const fromBitrate = Math.round((bitrates.at(-1) ?? 0) * bytesPerBit)
    const byteLength = bytesPerFrame?.(bitrates.length) ?? Math.max(1, fromBitrate)
    const chunk = { byteLength, timestamp, type: keyFrame ? 'key' : 'delta', copyTo: () => {} }

    this.output(chunk, { decoderConfig: { description: new Uint8Array([1]) } })
  }

  endFlush = () => {}

  flush(): Promise<void> {
    isFlushing = true

    return new Promise((resolve, reject) => {
      this.endFlush = () => reject(new Error('closed'))

      if (!isFlushEndless) {
        resolve()
      }
    })
  }

  close(): void {
    this.state = 'closed'
    this.endFlush()
  }
}

beforeAll(() => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))

  GlobalRegistrator.register()

  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => undefined,
    VideoEncoder: FakeVideoEncoder,
    VideoFrame: FakeVideoFrame,
    Path2D: class {},
  })

  const spies = [
    spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() =>
      DOMRect.fromRect({ width: 625, height: 360 }),
    ),
    spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:video'),
  ]

  // the button's own click is the one anchors have too, so only theirs is taken over
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    downloads.push(this.download)
  }

  const contextBefore = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'getContext')

  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement) {
      return fakeContext(this)
    },
  })

  // the page's classes outlive this file, so the next one gets them as they were
  putPageBack = () => {
    for (const spy of spies) {
      spy.mockRestore()
    }

    Reflect.deleteProperty(HTMLAnchorElement.prototype, 'click')

    if (contextBefore) {
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', contextBefore)
    }
  }
})

beforeEach(() => {
  isSupported = true
  isBroken = false
  isFullUntil = 0
  isFlushEndless = false
  isFlushing = false
  isArtThere = true
  encodedFrames = 0
  bitrates = []
  bytesPerBit = 0
  bytesPerFrame = undefined
  downloads = []
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
})

afterAll(async () => {
  putPageBack()
  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

async function show(props: Partial<MatchPlayerProps> = {}) {
  const handle = createRef<ReplayViewerHandle>()

  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)

  // the browser answers whether it can make a video a moment later
  await act(async () => {
    root.render(<MatchPlayer ref={handle} timeline={timeline} art={art} players={players} {...props} />)
    await Bun.sleep(0)
  })

  return handle
}

const buttons = () => [...container.querySelectorAll('button')]

const button = (name: string) =>
  buttons().find((element) => element.getAttribute('aria-label') === name || element.textContent?.startsWith(name))

async function press(name: string): Promise<void> {
  const found = button(name)

  if (!found) {
    throw new Error(`no button called ${name}`)
  }

  await act(async () => found.click())
}

async function pickClip(): Promise<void> {
  await press('Save')
  await press('Clip')
}

async function pointer(element: Element | null, type: string, clientX: number, pointerId = 1): Promise<void> {
  await act(async () => {
    element?.dispatchEvent(new PointerEvent(type, { button: 0, pointerId, clientX, bubbles: true }))

    // the line is let go of once the event is over
    if (type === 'pointerup') {
      await Bun.sleep(1)
    }
  })
}

async function until(isDone: () => boolean): Promise<void> {
  for (let tries = 0; tries < 200 && !isDone(); tries += 1) {
    await act(() => Bun.sleep(5))
  }
}

const saveLine = () => container.querySelector('.btv-save-line')?.textContent ?? null
const end = (name: string) => container.querySelector<HTMLElement>(`[role="slider"][aria-label="${name}"]`)

describe('saving a video', () => {
  test('is only offered where the browser can make one', async () => {
    isSupported = false
    await show()

    expect(button('Save')).toBeUndefined()
  })

  test('says how long and how big a clip and the whole match are', async () => {
    await show({ defaultStep: 400 })
    await press('Save')

    const choices = [...container.querySelectorAll('.btv-save-video')].map((element) => element.textContent)

    // the clip is the KO being watched, and the match stays two seconds on its end
    expect(choices).toEqual(['Clip6 s · 3 MB', 'Match12 s · 6 MB'])
  })

  test("offers the match's own file beside the videos, and by itself where there are none", async () => {
    const replayFile = { href: '/match/1/replay', fileName: 'alpha.replay' }
    const rows = () => [...container.querySelectorAll('.btv-save-choice')].map((row) => row.firstChild?.textContent)

    await show({ replayFile })
    await press('Save')
    expect(rows()).toEqual(['Clip', 'Match', 'Replay file'])

    const link = container.querySelector<HTMLAnchorElement>('a.btv-save-choice')

    expect(link?.getAttribute('href')).toBe('/match/1/replay')
    expect(link?.download).toBe('alpha.replay')

    act(() => root.unmount())
    container.remove()
    isSupported = false
    await show({ replayFile })
    await press('Save')
    expect(rows()).toEqual(['Replay file'])
  })

  // paused between two steps
  test('copies a link to the moment the menu was opened at', async () => {
    const copied: string[] = []
    const write = spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text) => void copied.push(text))

    const linkRow = () => container.querySelector('button.btv-save-row')
    const momentLink = (timeMs: number) => `https://example.com/replays/1?t=${timeMs / 1000}`

    const handle = await show({ defaultStep: 100.3, momentLink })

    await press('Save')
    expect(linkRow()?.textContent).toBe('Link to 0:01Copy')

    // the match plays on meanwhile
    act(() => handle.current?.seek(400))
    await act(async () => linkRow()?.dispatchEvent(new MouseEvent('click', { bubbles: true })))

    expect(copied).toEqual(['https://example.com/replays/1?t=1.605'])
    expect(linkRow()?.textContent).toBe('Link copied')
    expect(container.querySelector('.btv-save-rows [role=status]')?.textContent).toBe('Link copied')

    write.mockRejectedValueOnce(new Error('not allowed'))
    await act(async () => linkRow()?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(linkRow()?.textContent).toBe("Couldn't copy")

    write.mockRestore()
  })

  test("offers the match's own file while the match is still loading", async () => {
    await act(async () => {
      container = document.createElement('div')
      document.body.append(container)
      root = createRoot(container)

      root.render(
        <ReplayViewer
          replay={{ state: 'parsing', id: '1' }}
          replayFile={{ href: '/match/1/replay', fileName: 'alpha.replay' }}
        />,
      )
    })

    await press('Save')
    expect(container.querySelectorAll('.btv-save-choice')).toHaveLength(1)
    expect(container.querySelector('a.btv-save-choice')?.getAttribute('href')).toBe('/match/1/replay')
  })

  test('downloads the whole match under the names of who played', async () => {
    await show()
    await press('Save')
    await press('Match')
    await until(() => downloads.length > 0)

    expect(downloads).toEqual(['Alpha vs Bravo.mp4'])
    // ten seconds and the two after the last KO, at 60 a second
    expect(encodedFrames).toBe(720)
    expect(saveLine()).toBe('Saved · 12 s · 6 MB')
  })

  test('saves the clip as long as its ends were left', async () => {
    const handle = await show()

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 125, toStep: 250 }))
    expect(saveLine()).toStartWith('2.0 s · 1 MB')

    await press('Save')
    await until(() => downloads.length > 0)
    expect(encodedFrames).toBe(120)
  })

  test('moves an end with the keys, and shows the match there', async () => {
    const handle = await show()

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 0, toStep: 625 }))

    await act(async () => {
      end('Clip start')?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true, cancelable: true }),
      )
    })

    // a second is 62.5 steps
    expect(end('Clip start')?.getAttribute('aria-valuenow')).toBe('63')
    expect(handle.current?.getStep()).toBe(63)
  })

  test('drags an end by as much as the pointer went, and no further than a second from the other', async () => {
    const handle = await show()

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 400 }))

    // the line is as many pixels wide as the match has steps, and the end is taken hold of beside its edge
    await pointer(end('Clip start'), 'pointerdown', 88)
    await pointer(end('Clip start'), 'pointermove', 90)
    expect(end('Clip start')?.getAttribute('aria-valuenow')).toBe('100')

    await pointer(end('Clip start'), 'pointermove', 98)
    expect(end('Clip start')?.getAttribute('aria-valuenow')).toBe('110')
    expect(button('Play')).toBeDefined()

    await pointer(end('Clip start'), 'pointermove', 600)
    expect(end('Clip start')?.getAttribute('aria-valuenow')).toBe('338')
    expect(handle.current?.getStep()).toBe(338)

    // and once it is let go the clip plays again
    await pointer(end('Clip start'), 'pointerup', 600)
    expect(button('Pause')).toBeDefined()
  })

  test('shows what leads up to an end that was dragged', async () => {
    const handle = await show()

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 400 }))
    await pointer(end('Clip end'), 'pointerdown', 400)
    await pointer(end('Clip end'), 'pointermove', 500)
    expect(handle.current?.getStep()).toBe(500)

    // two seconds are 125 steps
    await pointer(end('Clip end'), 'pointerup', 500)
    expect(handle.current?.getStep()).toBe(375)
  })

  test('drags the clip as a whole, and a press in it shows the match there', async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ onClipChange: (clip) => told.push(clip) })

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 400 }))
    await pointer(end('Clip'), 'pointerdown', 200)
    await pointer(end('Clip'), 'pointermove', 250)
    await pointer(end('Clip'), 'pointerup', 250)
    expect(told.at(-1)).toEqual({ fromStep: 150, toStep: 450 })

    await pointer(end('Clip'), 'pointerdown', 300)
    await pointer(end('Clip'), 'pointerup', 300)
    expect(told.at(-1)).toEqual({ fromStep: 150, toStep: 450 })
    expect(handle.current?.getStep()).toBe(300)
  })

  test('moves the clip to where the seek line is pressed', async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ onClipChange: (clip) => told.push(clip) })

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 300 }))
    await pointer(end('Seek'), 'pointerdown', 350)

    expect(told.at(-1)).toEqual({ fromStep: 350, toStep: 550 })
    expect(handle.current?.getStep()).toBe(350)
  })

  test('keeps the line still under a press that moves a little, and the clip its length at the end', async () => {
    const told: Array<Stretch | null> = []
    const long = { ...timeline, endStep: 6250 }
    const handle = await show({ timeline: long, onClipChange: (clip) => told.push(clip) })
    const width = () => container.querySelector<HTMLElement>('.btv-seek-strip')?.style.marginLeft

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 1000, toStep: 1300 }))

    const before = width()

    // ten steps a pixel
    await pointer(end('Seek'), 'pointerdown', 170)
    await pointer(end('Seek'), 'pointermove', 171)
    expect(told.at(-1)).toEqual({ fromStep: 1710, toStep: 2010 })
    expect(width()).toBe(before)

    // past the line's edge
    await pointer(end('Seek'), 'pointermove', 500)
    expect(told.at(-1)).toEqual({ fromStep: 1775, toStep: 2075 })

    await pointer(end('Seek'), 'pointerup', 500)
    expect(width()).not.toBe(before)

    await act(async () => handle.current?.setClip({ fromStep: 5700, toStep: 6000 }))
    await pointer(end('Seek'), 'pointerdown', 625)
    await pointer(end('Seek'), 'pointerup', 625)
    expect(told.at(-1)).toEqual({ fromStep: 5950, toStep: 6250 })
  })

  test('keeps the line still until the last finger is off it, also when the page keeps that to itself', async () => {
    const long = { ...timeline, endStep: 6250 }
    const handle = await show({ timeline: long })
    const place = () => container.querySelector<HTMLElement>('.btv-seek-strip')?.style.marginLeft

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 1000, toStep: 1300 }))

    const before = place()

    await pointer(end('Seek'), 'pointerdown', 175)
    await pointer(end('Clip'), 'pointerdown', 180, 2)
    await pointer(end('Clip'), 'pointerup', 180, 2)
    expect(place()).toBe(before)

    end('Seek')?.addEventListener('pointerup', (event) => event.stopPropagation())
    await pointer(end('Seek'), 'pointerup', 175)
    expect(place()).not.toBe(before)
  })

  test('goes to a KO beside the part shown when the page answers a click on it', async () => {
    const told: Array<Stretch | null> = []
    const long = { ...timeline, endStep: 6250 }
    const handle = await show({ timeline: long, onClipChange: (clip) => told.push(clip) })
    const knockout = { fromStep: 1000, toStep: 1300 }

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 3000, toStep: 3300 }))
    await pointer(end('Seek'), 'pointerdown', 300)

    await act(async () => {
      end('Seek')?.dispatchEvent(new PointerEvent('pointerup', { button: 0, pointerId: 1, bubbles: true }))
      handle.current?.setClip(knockout)
      await Bun.sleep(1)
    })

    expect(told.at(-1)).toEqual(knockout)
  })

  test('can be dragged again after its handle went away under a finger', async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ onClipChange: (clip) => told.push(clip), onError: () => {} })

    isBroken = true
    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 400 }))
    await pointer(end('Clip start'), 'pointerdown', 100)
    await pointer(end('Clip start'), 'pointermove', 120)
    await press('Save')
    await until(() => saveLine()?.startsWith("Couldn't") ?? false)

    await pointer(end('Clip end'), 'pointerdown', 400, 2)
    await pointer(end('Clip end'), 'pointermove', 450, 2)
    expect(told.at(-1)).toEqual({ fromStep: 120, toStep: 450 })
  })

  test('is dragged by one finger at a time', async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ onClipChange: (clip) => told.push(clip) })

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 400 }))
    await pointer(end('Clip start'), 'pointerdown', 100)
    await pointer(end('Clip start'), 'pointermove', 120)
    await pointer(end('Clip end'), 'pointerdown', 400, 2)
    await pointer(end('Clip end'), 'pointermove', 500, 2)
    await pointer(end('Clip end'), 'pointerup', 500, 2)
    await pointer(end('Clip start'), 'pointermove', 130)
    await pointer(end('Clip start'), 'pointerup', 130)

    expect(told.at(-1)).toEqual({ fromStep: 130, toStep: 400 })
    expect(button('Pause')).toBeDefined()
  })

  test("steps through the clip with the viewer's keys, and takes it along to another part of the match", async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ onClipChange: (clip) => told.push(clip) })

    const key = (name: string) =>
      act(async () => {
        const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })

        container.querySelector('.btv-play')?.dispatchEvent(event)
      })

    await pickClip()
    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 300 }))
    await key('l')
    expect(told.at(-1)).toEqual({ fromStep: 100, toStep: 300 })
    expect(handle.current?.getStep()).toBe(299)

    await key('Home')
    expect(told.at(-1)).toEqual({ fromStep: 0, toStep: 200 })
  })

  test('starts another match as it would without a clip', async () => {
    const handle = await show({ defaultStep: 420 })

    await pickClip()

    await act(async () => {
      root.render(
        <MatchPlayer
          ref={handle}
          timeline={{ ...timeline }}
          art={art}
          players={players}
          defaultStep={7}
          defaultPlaying
        />,
      )

      await Bun.sleep(0)
    })

    expect(handle.current?.getStep()).toBe(7)
    expect(button('Pause')).toBeDefined()
  })

  test('goes back to where the replay was when saving is cancelled', async () => {
    isArtThere = false

    const handle = await show({ defaultStep: 420 })

    await pickClip()
    await press('Save')
    expect(handle.current?.getStep()).toBe(119)

    await press('Cancel')
    expect(handle.current?.getStep()).toBe(420)
  })

  test('answers a page with null when a video failed', async () => {
    isBroken = true

    const handle = await show({ onError: () => {} })

    await press('Save')
    await press('Match')
    await until(() => saveLine()?.startsWith("Couldn't save") ?? false)

    expect(handle.current?.setClip({ fromStep: 100, toStep: 300 })).toBeNull()
    expect(end('Clip start')).toBeNull()
  })

  test('plays the clip while it is picked, and goes back to where the replay was when it is cancelled', async () => {
    const handle = await show({ defaultStep: 420 })

    await pickClip()
    expect(button('Pause')).toBeDefined()
    // the clip begins with what led to the KO
    expect(handle.current?.getStep()).toBe(119)

    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })

    end('Clip')?.focus()
    await act(async () => end('Clip')?.dispatchEvent(escape))

    // a dialog round the viewer stays open
    expect(escape.defaultPrevented).toBe(true)
    expect(saveLine()).toBeNull()
    expect(handle.current?.getStep()).toBe(420)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Play')
  })

  test('is let go of on Escape from elsewhere on the page too', async () => {
    await show()
    await pickClip()

    await act(async () => {
      document.body.focus()
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(saveLine()).toBeNull()
  })

  test('leaves Escape to a field, a dialog and another viewer, and keeps it from a dialog it sits in', async () => {
    const reached: string[] = []

    await show({ children: <input aria-label="Note" /> })
    await pickClip()

    const others = document.createElement('div')

    others.innerHTML = '<div role="dialog"><button></button></div><div class="btv"><button></button></div>'
    container.append(others)

    const pressEscape = (target: HTMLElement | null) =>
      act(async () => {
        target?.focus()
        target?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })

    await pressEscape(container.querySelector('input'))

    for (const each of others.querySelectorAll('button')) {
      await pressEscape(each)
    }

    expect(saveLine()).not.toBeNull()

    const listen = () => reached.push('page')

    document.addEventListener('keydown', listen)
    await pressEscape(document.body)
    expect(saveLine()).toBeNull()
    expect(reached).toEqual(['page'])

    container.setAttribute('role', 'dialog')
    await pickClip()
    await pressEscape(document.body)
    document.removeEventListener('keydown', listen)

    expect(saveLine()).toBeNull()
    expect(reached).toEqual(['page'])
  })

  test('closes an open menu before it lets go of a video that failed', async () => {
    isBroken = true
    await show({ onError: () => {} })
    await press('Save')
    await press('Match')
    await until(() => saveLine()?.startsWith("Couldn't") ?? false)

    const speed = container.querySelector<HTMLElement>('.btv-speed button')

    await act(async () => speed?.click())
    expect(speed?.getAttribute('aria-expanded')).toBe('true')

    const pressEscape = () =>
      act(async () => {
        document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })

    await pressEscape()
    expect(speed?.getAttribute('aria-expanded')).toBe('false')
    expect(saveLine()).toStartWith("Couldn't save")

    await pressEscape()
    expect(saveLine()).toBeNull()
  })

  test('keeps the keyboard in the viewer as its buttons come and go', async () => {
    await show()
    await pickClip()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Pause')

    await press('Cancel')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Play')
  })

  test('goes on from a page that moves the clip while it is told of it', async () => {
    const told: Array<Stretch | null> = []

    const handle = await show({
      onClipChange: (clip) => {
        told.push(clip)

        if (clip) {
          handle.current?.setClip({ ...clip, fromStep: 200 })
        }
      },
    })

    await pickClip()

    expect(told).toEqual([
      { fromStep: 119, toStep: 525 },
      { fromStep: 200, toStep: 525 },
    ])
  })

  test('tells the page the clip is over when the viewer goes', async () => {
    const told: Array<Stretch | null> = []

    await show({ onClipChange: (clip) => told.push(clip) })
    await pickClip()
    act(() => root.unmount())

    expect(told.at(-1)).toBeNull()
  })

  test('gives the keyboard back when it finishes by itself', async () => {
    isArtThere = false
    await show()
    await press('Save')
    await press('Match')
    button('Cancel')?.focus()

    isArtThere = true
    await until(() => downloads.length > 0)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Play')
  })

  test('lets go of a clip when the art is loaded again, which may fail', async () => {
    const told: Array<Stretch | null> = []
    const onClipChange = (clip: Stretch | null) => told.push(clip)

    await show({ onClipChange })
    await pickClip()

    await act(async () => {
      root.render(<MatchPlayer timeline={timeline} art={{ ...art }} players={players} onClipChange={onClipChange} />)
      await Bun.sleep(0)
    })

    expect(told.at(-1)).toBeNull()
    expect(saveLine()).toBeNull()
  })

  test('has the bar to itself while a note about the art is up', async () => {
    await show({ noteFor: () => ({ copy: "Legends didn't load", onRetry: () => {} }) })
    expect(button('Try again')).toBeDefined()

    await pickClip()
    expect(button('Try again')).toBeUndefined()
    expect(saveLine()).toStartWith('6.5 s')
  })

  test('fails when the art it was drawn with is loaded again', async () => {
    isArtThere = false

    const handle = await show()

    await press('Save')
    await press('Match')

    await act(async () => {
      root.render(<MatchPlayer ref={handle} timeline={timeline} art={{ ...art }} players={players} />)
      await Bun.sleep(0)
    })

    isArtThere = true
    await act(() => Bun.sleep(50))

    expect(saveLine()).toStartWith("Couldn't save")
    expect(downloads).toEqual([])
  })

  test('tells a page with its own timeline the clip, until it is over', async () => {
    const told: Array<Stretch | null> = []
    const handle = await show({ track: false, onClipChange: (clip) => told.push(clip) })

    await act(async () => handle.current?.setClip({ fromStep: 1, toStep: 200 }))
    expect(told).toEqual([])

    await pickClip()
    expect(end('Clip start')).toBeNull()

    await act(async () => handle.current?.setClip({ fromStep: 100, toStep: 9000 }))
    await press('Cancel')

    expect(told).toEqual([{ fromStep: 119, toStep: 525 }, { fromStep: 100, toStep: 625 }, null])
    expect(downloads).toEqual([])
  })

  test('says when it failed, tells the page and can try again', async () => {
    const errors: string[] = []

    isBroken = true
    await show({ onError: (error) => errors.push(error.message) })
    await press('Save')
    await press('Match')
    await until(() => errors.length > 0)

    expect(saveLine()).toStartWith("Couldn't save")
    expect(errors).toEqual(['no room to encode'])

    isBroken = false
    await press('Try again')
    await until(() => downloads.length > 0)
    expect(downloads).toHaveLength(1)
  })

  // the first looks at the clock are a second apart, so a wait of 15 s is over at once. then it stands still, as making
  // the video takes a turn off whenever some time has passed
  function hurryClock(): Disposable {
    let nowMs = performance.now()
    let looksLeft = 40

    return spyOn(performance, 'now').mockImplementation(() => {
      looksLeft -= 1
      nowMs += looksLeft > 0 ? 1000 : 0

      return nowMs
    })
  }

  test('makes the video without a map picture that never comes', async () => {
    const handle = await show({ art: { ...art, arePicturesComing: () => true } })

    using _hurried = hurryClock()

    expect(await handle.current?.makeVideo({ clip: { fromStep: 0, toStep: 63 } })).toBeInstanceOf(Blob)
  })

  test('makes no video that would lose a player whose art never comes', async () => {
    const handle = await show({ art: { ...art, drawPlayer: () => false } })

    using _hurried = hurryClock()

    await expect(handle.current?.makeVideo({ clip: { fromStep: 0, toStep: 63 } })).rejects.toThrow('is still loading')
  })

  test('gives a page the video itself, and downloads nothing', async () => {
    const percents: number[] = []
    const handle = await show({ controls: false })
    const clip = { fromStep: 100, toStep: 225 }

    const video = await handle.current?.makeVideo({ clip, onProgress: (percent) => percents.push(percent) })

    expect(video?.type).toBe('video/mp4')
    expect(encodedFrames).toBe(120)
    expect(percents.at(-1)).toBe(99)
    expect(percents).toEqual([...percents].sort((one, other) => one - other))
    expect(downloads).toEqual([])
  })

  test('gives a page the whole match, and keeps a clip inside it', async () => {
    const handle = await show()

    await handle.current?.makeVideo()

    // ten seconds of match and two on its last moment
    expect(encodedFrames).toBe(720)

    encodedFrames = 0
    await handle.current?.makeVideo({ clip: { fromStep: -50, toStep: 5 } })

    expect(encodedFrames).toBeGreaterThanOrEqual(60)
    expect(encodedFrames).toBeLessThan(65)
  })

  test('makes a video that came out too big again with less', async () => {
    const handle = await show()
    const second = { fromStep: 0, toStep: 63 }

    // twice what was asked for: 60 frames of a second that is 8 bits a byte
    bytesPerBit = 2 / 8 / 60

    const video = await handle.current?.makeVideo({ clip: second, maxBytes: 200_000 })

    expect(bitrates).toHaveLength(2)
    expect(bitrates[1]).toBeLessThan((bitrates[0] ?? 0) * 0.55)
    expect(video?.size).toBeLessThanOrEqual(200_000)
  })

  test("rejects when a video can't be made as small as the page wants", async () => {
    const handle = await show()

    await expect(handle.current?.makeVideo({ clip: { fromStep: 0, toStep: 63 }, maxBytes: 50 })).rejects.toThrow(
      "doesn't fit in 50 bytes",
    )

    expect(bitrates).toHaveLength(3)
    await expect(handle.current?.makeVideo({ maxBytes: 0 })).rejects.toThrow('more than 0')
  })

  test('makes a saved clip fit in what Discord takes without Nitro', async () => {
    const handle = await show({ timeline: { ...timeline, endStep: 6000 } })

    // 1.2 times what was asked for
    bytesPerBit = 1.2 / 8 / 60
    await pickClip()
    // 45 seconds
    await act(async () => handle.current?.setClip({ fromStep: 0, toStep: 2813 }))
    await press('Save')
    await until(() => downloads.length > 0)

    expect(bitrates.map((bitrate) => Math.round(bitrate / 100_000))).toEqual([32, 27])
  })

  test('keeps the smallest there was', async () => {
    const handle = await show()

    // each time bigger than the last, whatever the bitrate
    bytesPerFrame = (attempt) => attempt * 1000

    const clip = { fromStep: 0, toStep: 63 }
    const failure = handle.current?.makeVideo({ clip, maxBytes: 50_000 })

    await expect(failure).rejects.toThrow(/the smallest was 6\d{4}$/)
    expect(bitrates).toHaveLength(3)
  })

  test("stops a page's video when the page says so, and when the viewer goes", async () => {
    isArtThere = false

    const reason = new Error('enough')
    const stopped = new AbortController()
    const handle = await show()
    const failureOf = (video?: Promise<Blob>) => video?.catch((error: unknown) => error)
    const whenStopped = failureOf(handle.current?.makeVideo({ signal: stopped.signal }))
    const whenGone = failureOf(handle.current?.makeVideo())

    stopped.abort(reason)
    expect(await whenStopped).toBe(reason)

    act(() => root.unmount())
    expect(String(await whenGone)).toContain('is gone')
  })

  test('makes no video for a handle that outlived its viewer', async () => {
    const handle = await show()
    const viewer = handle.current

    act(() => root.unmount())

    await expect(viewer?.makeVideo()).rejects.toThrow('is gone')
  })

  test('can be stopped while the encoder is on its last frames', async () => {
    const reason = new Error('enough')
    const stopped = new AbortController()
    const handle = await show()

    isFlushEndless = true

    const video = handle.current?.makeVideo({ signal: stopped.signal, clip: { fromStep: 0, toStep: 63 } })
    const failure = video?.catch((error: unknown) => error)

    await until(() => isFlushing)
    stopped.abort(reason)

    expect(await failure).toBe(reason)
  })

  test("says why a browser that can't make a video has none", async () => {
    isSupported = false

    const handle = await show()

    await expect(handle.current?.makeVideo()).rejects.toThrow('no H.264 encoder')
  })

  test('goes on when the encoder never says it took a frame', async () => {
    const handle = await show()

    isFullUntil = performance.now() + 50

    expect(await handle.current?.makeVideo({ clip: { fromStep: 0, toStep: 63 } })).toBeInstanceOf(Blob)
  })

  test('stops when it is cancelled', async () => {
    // waits for the art before its first frame
    isArtThere = false
    await show()
    await press('Save')
    await press('Match')
    expect(saveLine()).toStartWith('Saving')

    await press('Cancel')
    isArtThere = true
    await act(() => Bun.sleep(50))

    expect(saveLine()).toBeNull()
    expect(downloads).toEqual([])
    expect(encodedFrames).toBe(0)
  })
})

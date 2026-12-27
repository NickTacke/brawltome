import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import { fakeContext, viewerTimeline } from '@brawltome/match-drawing/testing'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import {
  atPercent,
  defaultSound,
  keepSoundSettings,
  musicAtPercent,
  musicPercentOf,
  musicToggled,
  muteToggled,
  percentOf,
} from '../src/hooks/sound-settings'
import type { MatchPlayerProps } from '../src/player/MatchPlayer'
import { MatchPlayer } from '../src/player/MatchPlayer'
import { SoundBars } from '../src/ui/SoundMenu'

const timeline = {
  ...viewerTimeline(),
  sounds: { names: ['MVT_Jump_Play'], played: [[1, 0]] as Array<[number, number]> },
}

const art = { drawPlayer: () => {} }

class SilentAudio {
  state = 'suspended'
  resume = () => Promise.resolve()
  suspend = () => Promise.resolve()
  close = () => Promise.resolve()
}

let root: Root
let container: HTMLElement
let asked: string[]

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, AudioContext: SilentAudio })
  HTMLElement.prototype.getBoundingClientRect = () => DOMRect.fromRect({ width: 640, height: 360 })

  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value(this: HTMLCanvasElement) {
      return fakeContext(this)
    },
  })
})

beforeEach(() => {
  asked = []

  // a library that never arrives, as only what is asked for matters here
  globalThis.fetch = Object.assign(
    (url: unknown) => {
      asked.push(String(url))

      return new Promise<Response>(() => {})
    },
    { preconnect: () => {} },
  )

  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  keepSoundSettings(defaultSound)
  localStorage.clear()
})

afterAll(async () => {
  Reflect.deleteProperty(globalThis, 'AudioContext')
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  await GlobalRegistrator.unregister()
})

function render(props: Partial<MatchPlayerProps> = {}): void {
  act(() =>
    root.render(<MatchPlayer timeline={timeline} art={art} players={[]} soundLibraryUrl="/sounds" {...props} />),
  )
}

const soundButton = () => container.querySelector('.btv-sound .btv-menu-button')
const press = (selector: string) => act(() => container.querySelector<HTMLElement>(selector)?.click())
const kept = () => JSON.parse(localStorage.getItem('btv-sound') ?? 'null')

test('has a sound button only for a match with sounds, on a page with a library, beside its controls', () => {
  render()
  expect(soundButton()?.getAttribute('aria-label')).toBe('Sound, on')

  render({ soundLibraryUrl: undefined })
  expect(soundButton() === null).toBe(true)

  render({ timeline: { ...timeline, sounds: null } })
  expect(soundButton() === null).toBe(true)
})

test('asks for the library when the match plays, not before', () => {
  render()
  expect(asked).toEqual([])

  press('.btv-play')
  expect(asked).toEqual(['/sounds/index.json'])
})

test('has no sound without controls, as nobody could turn it off', () => {
  render({ controls: false, defaultPlaying: true })

  expect(asked).toEqual([])
})

test('keeps what the visitor picks, and asks for nothing once it is muted', () => {
  render()
  press('.btv-sound .btv-menu-button')
  press('.btv-sound [aria-label="Mute"]')

  expect(soundButton()?.getAttribute('aria-label')).toBe('Sound, off')
  expect(kept()).toEqual({ ...defaultSound, isOn: false })

  press('.btv-play')
  expect(asked).toEqual([])
})

// a press as a browser tells of it: which pointer, then the click
const pressWith = (pointerType: string) =>
  act(() => {
    const target = soundButton()

    target?.dispatchEvent(new PointerEvent('pointerdown', { pointerType, bubbles: true }))
    target?.dispatchEvent(new MouseEvent('click', { detail: 1, bubbles: true }))
  })

const isOpen = () => soundButton()?.getAttribute('aria-expanded') === 'true'

test('opens under a mouse, whose click mutes, and closes a little after it left', async () => {
  render()
  act(() => void soundButton()?.dispatchEvent(new PointerEvent('pointerover', { pointerType: 'mouse', bubbles: true })))
  expect(isOpen()).toBe(true)

  pressWith('mouse')
  expect(isOpen()).toBe(true)
  expect(kept()).toMatchObject({ isOn: false })

  act(() => void soundButton()?.dispatchEvent(new PointerEvent('pointerout', { pointerType: 'mouse', bubbles: true })))
  expect(isOpen()).toBe(true)
  await act(() => Bun.sleep(300))
  expect(isOpen()).toBe(false)
})

const pointer = (target: Element | null, type: string, options: PointerEventInit) =>
  act(() => void target?.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, ...options })))

test('stays open when the mouse comes back, or leaves in the middle of a drag', async () => {
  render()
  pointer(soundButton(), 'pointerover', { pointerType: 'mouse' })
  pointer(soundButton(), 'pointerout', { pointerType: 'mouse' })
  pointer(soundButton(), 'pointerover', { pointerType: 'mouse' })
  await act(() => Bun.sleep(300))
  expect(isOpen()).toBe(true)

  pointer(soundButton(), 'pointerout', { pointerType: 'mouse', buttons: 1 })
  await act(() => Bun.sleep(300))
  expect(isOpen()).toBe(true)
})

test('opens under nothing but a mouse', () => {
  render()
  pointer(soundButton(), 'pointerover', { pointerType: 'touch' })

  expect(isOpen()).toBe(false)
})

test('stays closed under a mouse that passes while another menu is open', () => {
  render()
  press('.btv-view .btv-menu-button')
  pointer(soundButton(), 'pointerover', { pointerType: 'mouse' })

  expect(isOpen()).toBe(false)
})

test('opens and closes with a key after a mouse muted it', () => {
  // a key's click counts no presses
  const pressKey = () =>
    act(() => void soundButton()?.dispatchEvent(new MouseEvent('click', { detail: 0, bubbles: true })))

  render()
  pressWith('mouse')
  expect(isOpen()).toBe(true)

  pressKey()
  expect(isOpen()).toBe(false)

  pressKey()
  expect(isOpen()).toBe(true)
  expect(kept()).toMatchObject({ isOn: false })
})

// the bar is 640 px wide here
const soundBar = () => container.querySelector('.btv-sound .btv-sound-bar')

test('goes to where a mouse presses and along with it', () => {
  render()
  press('.btv-sound .btv-menu-button')
  pointer(soundBar(), 'pointerdown', { pointerType: 'mouse', clientX: 480 })
  expect(kept()).toMatchObject({ volume: 0.75 })

  pointer(soundBar(), 'pointermove', { pointerType: 'mouse', clientX: 160 })
  expect(kept()).toMatchObject({ volume: 0.25 })
})

test('keeps its volume under a finger that scrolls the menu', () => {
  render()
  press('.btv-sound .btv-menu-button')
  pointer(soundBar(), 'pointerdown', { pointerType: 'touch', clientX: 64 })
  pointer(soundBar(), 'pointermove', { pointerType: 'touch', clientX: 66 })
  pointer(soundBar(), 'pointercancel', { pointerType: 'touch', clientX: 66 })
  expect(kept()).toBeNull()

  pointer(soundBar(), 'pointerdown', { pointerType: 'touch', clientX: 64 })
  pointer(soundBar(), 'pointermove', { pointerType: 'touch', clientX: 128 })
  expect(kept()).toMatchObject({ volume: 0.2 })
})

test('keeps its volume under a finger that scrolls at a slant, or is taken to scroll after a drag', () => {
  render()
  press('.btv-sound .btv-menu-button')
  pointer(soundBar(), 'pointerdown', { pointerType: 'touch', clientX: 64, clientY: 100 })
  pointer(soundBar(), 'pointermove', { pointerType: 'touch', clientX: 84, clientY: 60 })
  pointer(soundBar(), 'pointercancel', { pointerType: 'touch' })
  expect(kept()).toBeNull()

  pointer(soundBar(), 'pointerdown', { pointerType: 'touch', clientX: 64, clientY: 100 })
  pointer(soundBar(), 'pointermove', { pointerType: 'touch', clientX: 128, clientY: 100 })
  pointer(soundBar(), 'pointercancel', { pointerType: 'touch' })
  expect(kept()).toMatchObject({ volume: defaultSound.volume })

  pointer(soundBar(), 'pointermove', { pointerType: 'touch', clientX: 320, clientY: 100 })
  expect(kept()).toMatchObject({ volume: defaultSound.volume })
})

test('holds on to the pointer, and gives the slider the keys', () => {
  const captured: number[] = []

  render()
  press('.btv-sound .btv-menu-button')

  const bar = soundBar() as HTMLElement

  bar.setPointerCapture = (id) => captured.push(id)
  pointer(bar, 'pointerdown', { pointerType: 'mouse', clientX: 320 })
  act(() => void bar.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })))

  expect(captured).toEqual([1])
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Sound volume')
})

test('stays open for the keyboard when a mouse passes', async () => {
  render()
  press('.btv-sound .btv-menu-button')

  const menu = container.querySelector('.btv-sound') as HTMLElement
  const query = menu.querySelector.bind(menu)

  // the page here can't tell how the focus came
  menu.querySelector = (selector: string) => (selector.endsWith(':focus-visible') ? query('input') : query(selector))

  pointer(soundButton(), 'pointerover', { pointerType: 'mouse' })
  pointer(soundButton(), 'pointerout', { pointerType: 'mouse' })
  await act(() => Bun.sleep(300))

  expect(isOpen()).toBe(true)
})

test('shows in its bars how loud it is', async () => {
  const sound = { settings: defaultSound, onChange: () => {}, levels: () => ({ sound: 0.5, music: 0.25 }) }

  act(() => root.render(<SoundBars {...sound} />))
  await act(() => Bun.sleep(50))

  const levels = [...container.querySelectorAll<HTMLElement>('.btv-sound-bar')].map((bar) =>
    bar.style.getPropertyValue('--btv-level'),
  )

  expect(levels).toEqual(['0.500', '0.250'])
})

test('takes a tap of a finger', () => {
  render()
  press('.btv-sound .btv-menu-button')
  pointer(soundBar(), 'pointerdown', { pointerType: 'touch', clientX: 160 })
  pointer(soundBar(), 'pointerup', { pointerType: 'touch', clientX: 160 })

  expect(kept()).toMatchObject({ volume: 0.25 })
})

test('has its bars in the view menu too, for a bar without room', () => {
  render()
  press('.btv-view .btv-menu-button')
  expect(container.querySelectorAll('.btv-view .btv-sound-bar')).toHaveLength(2)

  render({ soundLibraryUrl: undefined })
  expect(container.querySelectorAll('.btv-view .btv-sound-bar')).toHaveLength(0)
})

test('opens at a touch, which mutes nothing', () => {
  render()
  pressWith('touch')

  expect(isOpen()).toBe(true)
  expect(kept()).toBeNull()
})

test('mutes with the M key', () => {
  render()

  act(() => {
    const target = container.querySelector<HTMLElement>('.btv-play')

    target?.focus()
    target?.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
  })

  expect(kept()).toMatchObject({ isOn: false })
})

test('mutes the music alone', () => {
  render()
  press('.btv-sound .btv-menu-button')
  press('.btv-sound [aria-label="Mute the music"]')

  expect(kept()).toEqual({ ...defaultSound, hasMusic: false })
  expect(soundButton()?.getAttribute('aria-label')).toBe('Sound, on')
})

test('asks for nothing on a server-rendered page whose visitor muted it', async () => {
  keepSoundSettings({ ...defaultSound, isOn: false })

  const player = <MatchPlayer timeline={timeline} art={art} players={[]} soundLibraryUrl="/sounds" defaultPlaying />

  act(() => root.unmount())
  container.innerHTML = renderToString(player)

  await act(async () => {
    root = hydrateRoot(container, player)
  })

  expect(asked).toEqual([])
})

test('starts with the music below the sound', () => {
  expect(percentOf(defaultSound)).toBe(50)
  expect(musicPercentOf(defaultSound)).toBe(30)
})

test('has a volume of its own for the music, none of it at nothing', () => {
  const quieter = musicAtPercent(defaultSound, 40)

  expect(quieter).toMatchObject({ hasMusic: true, musicVolume: 0.4, volume: defaultSound.volume })
  expect(musicPercentOf(quieter)).toBe(40)
  expect(musicPercentOf(musicAtPercent(quieter, 0))).toBe(0)

  const dragged = musicAtPercent(musicAtPercent(quieter, 1), 0)

  expect(musicToggled(dragged)).toMatchObject({ hasMusic: true, musicVolume: 0.3 })
})

test('mutes at no volume, and is heard again when it is unmuted', () => {
  const muted = atPercent(atPercent(defaultSound, 1), 0)

  expect(muted.isOn).toBe(false)
  expect(percentOf(muted)).toBe(0)
  expect(muteToggled(muted)).toMatchObject({ isOn: true, volume: 0.3 })
  expect(muteToggled(muteToggled(defaultSound))).toEqual(defaultSound)
  expect(atPercent({ ...defaultSound, isOn: false }, 60)).toMatchObject({ isOn: true, volume: 0.6 })
})

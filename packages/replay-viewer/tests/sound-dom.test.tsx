import { afterAll, afterEach, beforeAll, beforeEach, expect, test } from 'bun:test'
import { fakeContext, viewerTimeline } from '@brawltome/match-drawing/testing'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import { atPercent, defaultSound, keepSoundSettings, muteToggled, percentOf } from '../src/hooks/sound-settings'
import type { MatchPlayerProps } from '../src/player/MatchPlayer'
import { MatchPlayer } from '../src/player/MatchPlayer'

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
  localStorage.clear()
  keepSoundSettings(defaultSound)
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

test('mutes at no volume, and is heard again when it is unmuted', () => {
  const muted = atPercent(atPercent(defaultSound, 1), 0)

  expect(muted.isOn).toBe(false)
  expect(percentOf(muted)).toBe(0)
  expect(muteToggled(muted)).toMatchObject({ isOn: true, volume: 0.2 })
  expect(muteToggled(muteToggled(defaultSound))).toEqual(defaultSound)
  expect(atPercent({ ...defaultSound, isOn: false }, 60)).toMatchObject({ isOn: true, volume: 0.6 })
})

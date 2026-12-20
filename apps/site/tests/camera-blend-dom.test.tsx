import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import type { Root } from 'react-dom/client'
import { createRoot } from 'react-dom/client'
import type { Camera } from '../src/components/match/stage/play-camera'
import { mixCameras, useCameraBlend } from '../src/components/match/stage/use-camera-blend'

// the camera's glide in a browser-like dom, on a clock and frames the test runs by hand

const blendMs = 450

const waitingFrames = new Map<number, FrameRequestCallback>()
let nextFrameId = 1
let clockMs = 1000

function runFrame(elapsedMs: number): void {
  clockMs += elapsedMs

  const callbacks = [...waitingFrames.values()]

  waitingFrames.clear()

  act(() => {
    for (const callback of callbacks) {
      callback(clockMs)
    }
  })
}

// the hook's latest result, as the component last rendered it
let shown: Camera
let root: Root

function Blend({ camera, source, onRender }: { camera: Camera; source: string; onRender: (latest: Camera) => void }) {
  onRender(useCameraBlend(camera, source))

  return null
}

function keepShown(latest: Camera): void {
  shown = latest
}

function show(camera: Camera, source: string): void {
  act(() => root.render(<Blend camera={camera} source={source} onRender={keepShown} />))
}

const swappedGlobals = ['requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT'] as const

let globalsBefore: Map<string, PropertyDescriptor | undefined>
let performanceNowBefore: () => number

beforeAll(() => {
  globalsBefore = new Map(swappedGlobals.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
  performanceNowBefore = performance.now.bind(performance)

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

  performance.now = () => clockMs
})

afterAll(async () => {
  performance.now = performanceNowBefore

  await GlobalRegistrator.unregister()

  for (const [name, descriptor] of globalsBefore) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor)
    } else {
      Reflect.deleteProperty(globalThis, name)
    }
  }
})

const first: Camera = { x: 0, y: 0, width: 100, height: 50 }
const moved: Camera = { x: 10, y: 0, width: 100, height: 50 }
const otherPath: Camera = { x: 300, y: 100, width: 200, height: 100 }

describe('the camera glide', () => {
  test('follows the camera on one path, and glides from the shown camera onto a new path', () => {
    root = createRoot(document.createElement('div'))
    show(first, 'game')

    expect(shown).toEqual(first)

    show(moved, 'game')

    expect(shown).toEqual(moved)
    expect(waitingFrames.size).toBe(0)

    show(otherPath, 'fixed')

    expect(shown).toEqual(moved)

    runFrame(blendMs / 2)

    expect(shown).toEqual(mixCameras(moved, otherPath, 0.5))

    runFrame(blendMs / 2)

    expect(shown).toEqual(otherPath)

    runFrame(16)

    expect(waitingFrames.size).toBe(0)

    act(() => root.unmount())
  })
})

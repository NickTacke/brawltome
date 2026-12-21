import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { ownScroll, useNearView } from '../src/components/match/page/replay/use-near-view'

const roots: Array<Element | Document | null | undefined> = []

class FakeObserver {
  constructor(_callback: unknown, options?: IntersectionObserverInit) {
    roots.push(options?.root)
  }

  observe(): void {}

  disconnect(): void {}
}

function Figure() {
  const figureRef = useRef<HTMLDivElement>(null)

  useNearView(figureRef)

  return <div ref={figureRef} />
}

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, IntersectionObserver: FakeObserver })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
  Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
  Reflect.deleteProperty(globalThis, 'IntersectionObserver')
})

describe('a figure', () => {
  test('is near by the list it scrolls in, and by the screen without one', () => {
    const root = createRoot(document.createElement('div'))

    act(() =>
      root.render(
        <>
          <Figure />
          <div {...ownScroll} id="list">
            <Figure />
          </div>
        </>,
      ),
    )

    const [ofPage, ofList] = roots

    expect(ofPage).toBeNull()
    expect(ofList).toMatchObject({ id: 'list' })

    act(() => root.unmount())
  })
})

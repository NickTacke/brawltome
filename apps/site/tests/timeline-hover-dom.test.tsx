import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { TimelineHover } from '../src/components/match/review/TimelineHover'
import { usePlotHover } from '../src/components/match/review/use-plot-hover'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const hover = { share: 0.25, leftPx: 200, screenX: 248, plotTopPx: 1030 }

beforeAll(() => {
  GlobalRegistrator.register()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
})

afterAll(async () => {
  await GlobalRegistrator.unregister()
})

function readoutOf(opensBelow: boolean): { className: string; style: string } {
  const container = document.createElement('div')
  const root = createRoot(container)

  document.body.append(container)

  act(() =>
    root.render(
      <TimelineHover
        hover={hover}
        insights={insights}
        lanes={[]}
        timeline={null}
        selectedSlot={1}
        opensBelow={opensBelow}
      />,
    ),
  )

  const readout = container.firstElementChild
  const placed = { className: readout?.className ?? '', style: readout?.getAttribute('style') ?? '' }

  act(() => root.unmount())
  container.remove()

  return placed
}

describe('the lanes readout', () => {
  test('opens above the lanes on the screen in the viewer fullscreen, where the page area would clip it', () => {
    const { className, style } = readoutOf(false)

    expect(className).toContain('bottom-full')
    expect(className).toContain('[.btv:fullscreen_&]:fixed')
    expect(className).toContain('left-[var(--share-left)]')
    expect(style).not.toMatch(/(^|;)\s*left:/)
    expect(style).toContain('--share-left: 25%')
    expect(style).toContain('--screen-x: 248px')
    expect(style).toContain('--plot-top: 1030px')
  })

  test('stays in its box when it opens below', () => {
    const { className } = readoutOf(true)

    expect(className).toContain('top-full')
    expect(className).not.toContain('[.btv:fullscreen_&]:fixed')
  })
})

function HoverProbe({ onHover }: { onHover: (isHovering: boolean) => void }) {
  const { plotRef, hover, track } = usePlotHover()

  onHover(hover !== null)

  return <div ref={plotRef} onPointerMove={track} />
}

describe('the lanes hover', () => {
  test('lets go on a scroll, which moves the lanes from under a still pointer', () => {
    const container = document.createElement('div')
    const root = createRoot(container)
    let isHovering = false

    document.body.append(container)
    act(() => root.render(<HoverProbe onHover={(next) => (isHovering = next)} />))

    const plot = container.firstElementChild

    if (!(plot instanceof HTMLElement)) {
      throw new Error('no plot rendered')
    }

    plot.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 500, width: 800, height: 40 })

    act(() => {
      plot.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 200, clientY: 520 }))
    })

    expect(isHovering).toBe(true)

    act(() => {
      document.dispatchEvent(new Event('scroll'))
    })

    expect(isHovering).toBe(false)

    act(() => root.unmount())
    container.remove()
  })
})

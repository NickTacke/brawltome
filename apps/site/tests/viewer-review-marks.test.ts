import { describe, expect, test } from 'bun:test'
import type { OverlayFrame } from '@brawltome/replay-viewer'
import { slotColour } from '../src/components/match/match-styles'
import { reviewMarksOf } from '../src/components/match/viewer/review-marks'
import { readInsights } from './match-fixtures'

const insights = readInsights('duel-a')
const stop = insights.insights.moments.find((moment) => moment.key === 'punish-2') ?? null

// the victim, slot 1, stands at 100,300 and the attacker, slot 2, at 400,300
// both in play until step 10, when the attacker is knocked out
const timeline = {
  positions: { every: 1, 1: { from: 0, x: [100], y: [300] }, 2: { from: 0, x: [400], y: [300] } },
  state: {
    1: { status: [[0, 'live']] },
    2: {
      status: [
        [0, 'live'],
        [10, 'ko'],
      ],
    },
  },
}

function frameAt(step: number, scale: number): OverlayFrame {
  return { step, scale, match: { timeline } } as unknown as OverlayFrame
}

let frame = frameAt(0, 2)

type Drawn = {
  arcs: Array<{ x: number; y: number; radius: number; color: string; isDashed: boolean }>
  texts: string[]
}

function drawnBy(draw: ((ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void) | undefined): Drawn {
  const drawn: Drawn = { arcs: [], texts: [] }
  let dash: number[] = []

  const ctx = {
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: '',
    textBaseline: '',
    setLineDash: (next: number[]) => {
      dash = next
    },
    beginPath: () => undefined,
    arc(x: number, y: number, radius: number) {
      drawn.arcs.push({ x, y, radius, color: String(this.strokeStyle), isDashed: dash.length > 0 })
    },
    stroke: () => undefined,
    fill: () => undefined,
    fillText: (text: string) => {
      drawn.texts.push(text)
    },
  }

  draw?.(ctx as unknown as CanvasRenderingContext2D, frame)

  return drawn
}

describe('the marks of a review stop', () => {
  test('nothing is drawn without a stop', () => {
    expect(reviewMarksOf(insights, null, null)).toBeUndefined()
  })

  test('rings the victim solid and the attacker dashed while it is headed for', () => {
    const { arcs, texts } = drawnBy(reviewMarksOf(insights, stop, null))

    expect(arcs).toEqual([
      { x: 100, y: 220, radius: 108, color: slotColour(1), isDashed: false },
      { x: 400, y: 220, radius: 108, color: slotColour(2), isDashed: true },
    ])

    expect(texts).toEqual([])
  })

  test('rings nobody who is knocked out, and keeps the ring big enough to read when zoomed out', () => {
    frame = frameAt(12, 0.05)

    const { arcs } = drawnBy(reviewMarksOf(insights, stop, null))

    frame = frameAt(0, 2)

    expect(arcs).toEqual([{ x: 100, y: 220, radius: 16 / 0.05, color: slotColour(1), isDashed: false }])
  })

  test('leaves out a hit whose spot was clamped to the edge of the box', () => {
    const moment = insights.insights.moments.find((entry) => entry.key === 'punish-2') ?? null
    const edgeHit = insights.insights.stage.marks.hits.find((hit) => hit.punishIndex === 2)

    if (!moment || !edgeHit) {
      throw new Error('no punish-2 in the fixture')
    }

    const edged = structuredClone(insights)

    for (const hit of edged.insights.stage.marks.hits) {
      if (hit.punishIndex === 2 && hit.timeMs === edgeHit.timeMs) {
        hit.x = 1
      }
    }

    const { texts } = drawnBy(reviewMarksOf(edged, moment, moment))

    expect(texts).toEqual(['2'])
  })

  test('numbers its hits where they landed once stood on', () => {
    const { arcs, texts } = drawnBy(reviewMarksOf(insights, stop, stop))
    const { box } = insights.insights.stage
    const hitArcs = arcs.slice(2)

    expect(texts).toEqual(['1', '2'])
    expect(hitArcs[0]?.x).toBeCloseTo(box.minX + 0.63 * box.width)
    expect(hitArcs[0]?.y).toBeCloseTo(box.minY + 0.785 * box.height)
    expect(hitArcs[0]?.color).toBe(slotColour(2))
  })
})

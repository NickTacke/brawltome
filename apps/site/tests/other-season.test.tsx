import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ChartLine } from '../src/components/player/history/chart-lines'
import { OtherSeason } from '../src/components/player/history/OtherSeason'
import type { ChartPoint } from '../src/components/player/rating-seasons'
import { seasonTotals } from '../src/components/player/rating-seasons'
import { chartPoint } from './history-samples'

const settledScale = { low: 1000, high: 2000 }
const scaleBeforeGlide = { low: 1000, high: 1500 }

function lineOf(points: ChartPoint[]): ChartLine {
  return { id: '42', title: 'Season 42', partner: null, points, totals: seasonTotals({ points }) }
}

// falls to 1,600 a little before its end and finishes at 1,900
const line = lineOf([
  chartPoint('2026-11-20T18:00:00.000Z', 10, 1400),
  chartPoint('2026-11-21T18:00:00.000Z', 90, 1600),
  chartPoint('2026-11-22T18:00:00.000Z', 100, 1900),
])

const peakOnly = lineOf([chartPoint('2026-11-28T02:00:00.000Z', 61, 1900)])

function markupOf(season: ChartLine, scale: typeof settledScale): string {
  return renderToStaticMarkup(<OtherSeason line={season} team={null} scale={scale} />)
}

function namePlace(markup: string): { side: string; percent: number } {
  const [, side, percent] = markup.match(/style="(top|bottom):(?:min|calc)\((-?[\d.]+)% \+ /) ?? []

  if (!side) {
    throw new Error(`find the place of the season's name: ${markup}`)
  }

  return { side, percent: Number(percent) }
}

describe('another season over the graph', () => {
  test('has its name under the lowest part of the line it stands by', () => {
    const { side, percent } = namePlace(markupOf(line, settledScale))
    const depthOfDip = 40

    expect(side).toBe('top')
    expect(percent).toBeGreaterThanOrEqual(depthOfDip)
  })

  test('has its name inside the graph while the scale still has to make room', () => {
    expect(namePlace(markupOf(line, scaleBeforeGlide)).percent).toBeGreaterThanOrEqual(0)
    expect(namePlace(markupOf(peakOnly, scaleBeforeGlide))).toEqual({ side: 'top', percent: 0 })
  })
})

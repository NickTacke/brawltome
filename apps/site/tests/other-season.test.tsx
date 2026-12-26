import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ChartLine } from '../src/components/player/history/chart-lines'
import { scaleOf } from '../src/components/player/history/chart-scale'
import { OtherSeason } from '../src/components/player/history/OtherSeason'
import type { ChartPoint } from '../src/components/player/rating-seasons'
import { seasonTotals } from '../src/components/player/rating-seasons'
import { chartPoint } from './history-samples'

const settledScale = { low: 1000, high: 2000 }
const scaleBeforeGlide = { low: 1000, high: 1500 }

function lineOf(points: ChartPoint[], partner: ChartLine['partner'] = null): ChartLine {
  return { id: '42', title: 'Season 42', partner, points, totals: seasonTotals({ points }) }
}

const peakOnly = lineOf([chartPoint('2026-11-28T02:00:00.000Z', 61, 1900)])

// each season runs over 100 games and ends at 1,900, after a dip at the given game
function dipAt(game: number, rating: number): ChartPoint[] {
  return [
    chartPoint('2026-11-20T18:00:00.000Z', 0, 1400),
    chartPoint('2026-11-21T18:00:00.000Z', game - 10, 1850),
    chartPoint('2026-11-22T18:00:00.000Z', game, rating),
    chartPoint('2026-11-23T18:00:00.000Z', 100, 1900),
  ]
}

function markupOf(line: ChartLine, scale = settledScale): string {
  return renderToStaticMarkup(<OtherSeason line={line} team={null} scale={scale} />)
}

function namePlace(line: ChartLine): { side: string; percent: number } {
  const markup = markupOf(line)
  const [, side, percent] = markup.match(/style="(top|bottom):(?:min|calc)\((-?[\d.]+)% \+ /) ?? []

  if (!side) {
    throw new Error(`find the place of the season's name: ${markup}`)
  }

  return { side, percent: Number(percent) }
}

describe('another season over the graph', () => {
  test('has its name under the lowest part of the line above it', () => {
    const { side, percent } = namePlace(lineOf(dipAt(85, 1600)))

    expect(side).toBe('top')
    expect(percent).toBeCloseTo(40, 0)
  })

  test('leaves more room for a name with a team', () => {
    const dip = dipAt(60, 1600)
    const withTeam = namePlace(lineOf(dip, { brawlhallaId: 8, name: 'Eight' }))

    expect(withTeam.percent).toBeCloseTo(40, 0)
    expect(namePlace(lineOf(dip)).percent).toBeLessThan(withTeam.percent)
  })

  test('has its name over a line with room above it', () => {
    const low = [chartPoint('2026-11-20T18:00:00.000Z', 0, 1200), chartPoint('2026-11-21T18:00:00.000Z', 100, 1300)]

    expect(namePlace(lineOf(low))).toEqual({ side: 'bottom', percent: 30 })
  })

  test('stays hidden until the scale has room for it', () => {
    const line = lineOf(dipAt(85, 1600))

    expect(markupOf(line, scaleBeforeGlide)).toContain('opacity-0')
    expect(markupOf(peakOnly, scaleBeforeGlide)).toContain('opacity-0')
    expect(markupOf(line)).not.toContain('opacity-0')
    expect(markupOf(peakOnly)).not.toContain('opacity-0')
  })

  test('shows a season that stood on the floor of a rank', () => {
    const rankFloor = 1680

    const shownCount = Array.from({ length: 40 }, (_, step) => step).filter((step) => {
      const points = Array.from({ length: 14 }, (_, index) => {
        const isOnFloor = index === 5 || index === 6
        const rating = isOnFloor ? rankFloor : rankFloor + 40 + ((index * 37 + step * 13) % 120)

        return chartPoint(`2026-11-${10 + index}T18:00:00.000Z`, index * (7 + step), rating)
      })

      return !markupOf(lineOf(points), scaleOf(points)).includes('opacity-0')
    }).length

    expect(shownCount).toBe(40)
  })
})

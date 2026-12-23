import type { PinnedPlayerRow, SeasonRating } from './account-model'
import type { LineStyle } from './line-styles'

export type ChartPlayer = Pick<PinnedPlayerRow, 'brawlhallaId' | 'name' | 'legendNameKey' | 'seasonRatings'> & {
  line: LineStyle
}

export type ChartDomain = { start: number; end: number; low: number; high: number }

const verticalPadding = 0.12
const minimumPaddingRating = 40
const dayMs = 24 * 60 * 60 * 1000

// null when nobody has a line this season
export function chartDomain(players: Array<Pick<ChartPlayer, 'seasonRatings'>>): ChartDomain | null {
  const ratings = players.flatMap(({ seasonRatings }) => seasonRatings)

  if (ratings.length === 0) {
    return null
  }

  const times = ratings.map(({ time }) => time)
  const values = ratings.map(({ rating }) => rating)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const padding = Math.max((high - low) * verticalPadding, minimumPaddingRating)

  return { start: Math.min(...times), end: Math.max(...times), low: low - padding, high: high + padding }
}

// every nth utc midnight inside the season so far, so the labels are whole days at even steps
export function dayTicks(start: number, end: number, mostTicks: number): number[] {
  const firstDay = Math.ceil(start / dayMs)
  const lastDay = Math.floor(end / dayMs)
  const everyDays = Math.max(1, Math.ceil((lastDay - firstDay + 1) / mostTicks))
  const ticks: number[] = []

  for (let day = lastDay; day >= firstDay; day -= everyDays) {
    ticks.unshift(day * dayMs)
  }

  return ticks
}

// an elo stays where the last game left it, so before the first point there is none and after the last it holds
export function ratingAt(ratings: SeasonRating[], time: number): number | null {
  const first = ratings[0]
  const last = ratings.at(-1)

  if (!first || !last || time < first.time) {
    return null
  }

  if (time >= last.time) {
    return last.rating
  }

  const nextIndex = ratings.findIndex((point) => point.time > time)
  const next = ratings[nextIndex]
  const previous = ratings[nextIndex - 1]

  if (!next || !previous) {
    return last.rating
  }

  const share = (time - previous.time) / (next.time - previous.time)

  return previous.rating + (next.rating - previous.rating) * share
}

export type EndMark = { brawlhallaId: number; y: number }

type Pool = { sum: number; count: number }

const poolMean = ({ sum, count }: Pool) => sum / count

// the closest rising row of numbers to the given one: neighbours that are out of order share their mean
function risingLevels(values: number[]): number[] {
  const pools: Pool[] = []

  for (const value of values) {
    let pool: Pool = { sum: value, count: 1 }
    let before = pools.at(-1)

    while (before && poolMean(before) > poolMean(pool)) {
      pool = { sum: before.sum + pool.sum, count: before.count + pool.count }
      pools.pop()
      before = pools.at(-1)
    }

    pools.push(pool)
  }

  return pools.flatMap((pool) => Array.from({ length: pool.count }, () => poolMean(pool)))
}

// faces at the end of lines that finish close together are pushed apart, as little as it takes and to both sides,
// so a group of faces stays centred on its lines. more faces than the plot has room for overlap evenly
export function spreadEndMarks(marks: EndMark[], roomyGap: number): EndMark[] {
  const gap = Math.min(roomyGap, 100 / Math.max(marks.length, 1))
  const sorted = [...marks].sort((upper, lower) => upper.y - lower.y)
  const levels = risingLevels(sorted.map((mark, index) => mark.y - index * gap))
  const spread = sorted.map((mark, index) => ({ ...mark, y: (levels[index] ?? mark.y) + index * gap }))
  const lowest = 100 - gap / 2

  spread.forEach((mark, index) => {
    const above = spread[index - 1]

    mark.y = Math.max(mark.y, above ? above.y + gap : gap / 2)
  })

  for (let index = spread.length - 1; index >= 0; index -= 1) {
    const mark = spread[index]
    const below = spread[index + 1]

    mark.y = Math.min(mark.y, below ? below.y - gap : lowest)
  }

  return spread
}

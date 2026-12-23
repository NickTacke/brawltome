import type { PinnedPlayerRow, SeasonRating } from './account-model'
import type { LineStyle } from './line-styles'

export type ChartPlayer = Pick<PinnedPlayerRow, 'brawlhallaId' | 'name' | 'legendNameKey' | 'seasonRatings'> & {
  line: LineStyle
}

// a stretch of elo that holds lines
export type RatingBand = { low: number; high: number }

// bands run from the lowest up. between two of them the axis is cut, so players far apart keep a readable line
export type ChartDomain = { start: number; end: number; low: number; high: number; bands: RatingBand[] }

const verticalPadding = 0.12
const minimumPaddingRating = 40
// an empty stretch of elo this tall is cut out of the axis
const smallestCutRating = 200
const cutPercent = 6
const dayMs = 24 * 60 * 60 * 1000

// a line needs two points
export function hasSeasonLine({ seasonRatings }: Pick<ChartPlayer, 'seasonRatings'>): boolean {
  return seasonRatings.length > 1
}

function ratingRange({ seasonRatings }: Pick<ChartPlayer, 'seasonRatings'>): RatingBand {
  const values = seasonRatings.map(({ rating }) => rating)

  return { low: Math.min(...values), high: Math.max(...values) }
}

function mergedBands(ranges: RatingBand[]): RatingBand[] {
  const bands: RatingBand[] = []

  for (const range of [...ranges].sort((lower, higher) => lower.low - higher.low)) {
    const below = bands.at(-1)

    if (below && range.low - below.high < smallestCutRating) {
      below.high = Math.max(below.high, range.high)
    } else {
      bands.push({ ...range })
    }
  }

  return bands
}

function bandHeights(bands: RatingBand[]): number {
  return bands.reduce((sum, { low, high }) => sum + high - low, 0)
}

// room above and below the lines. beside a cut it stays small enough that two bands can't meet
function paddedBands(bands: RatingBand[]): RatingBand[] {
  const roomy = Math.max(bandHeights(bands) * verticalPadding, minimumPaddingRating)
  const padding = bands.length > 1 ? Math.min(roomy, smallestCutRating / 4) : roomy

  return bands.map(({ low, high }) => ({ low: low - padding, high: high + padding }))
}

// null when nobody has a line this season
export function chartDomain(players: Array<Pick<ChartPlayer, 'seasonRatings'>>): ChartDomain | null {
  const drawn = players.filter(({ seasonRatings }) => seasonRatings.length > 0)
  const times = drawn.flatMap(({ seasonRatings }) => seasonRatings.map(({ time }) => time))
  const bands = paddedBands(mergedBands(drawn.map(ratingRange)))
  const lowest = bands[0]
  const highest = bands.at(-1)

  if (!lowest || !highest) {
    return null
  }

  return { start: Math.min(...times), end: Math.max(...times), low: lowest.low, high: highest.high, bands }
}

// how far down the plot an elo sits, in percent. every band has the same height per point of elo
export function ratingPercent({ bands }: Pick<ChartDomain, 'bands'>, rating: number): number {
  const percentPerRating = (100 - cutPercent * (bands.length - 1)) / bandHeights(bands)
  let top = 0

  for (const band of [...bands].reverse()) {
    if (rating >= band.low) {
      // an elo inside a cut stays inside it
      return Math.max(top + (band.high - rating) * percentPerRating, top === 0 ? -Infinity : top - cutPercent)
    }

    top += (band.high - band.low) * percentPerRating + cutPercent
  }

  return top - cutPercent
}

// where the axis is cut, as the top of each cut in percent
export function axisCuts(domain: Pick<ChartDomain, 'bands'>): number[] {
  return domain.bands.slice(1).map(({ low }) => ratingPercent(domain, low))
}

export const axisCutPercent = cutPercent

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

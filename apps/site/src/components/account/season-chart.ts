import type { PinnedPlayerRow, SeasonRating } from './account-model'

export type ChartPlayer = Pick<PinnedPlayerRow, 'brawlhallaId' | 'name' | 'legendNameKey' | 'tier' | 'seasonRatings'>
export type ChartDomain = { start: number; end: number; low: number; high: number }

const verticalPadding = 0.12
const minimumPaddingRating = 40

// null when nobody has a line this season
export function chartDomain(players: ChartPlayer[]): ChartDomain | null {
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

// faces at the end of lines that finish close together are pushed apart, as little as it takes. more faces than
// the plot has room for overlap evenly instead of leaving it
export function spreadEndMarks(marks: EndMark[], roomyGap: number): EndMark[] {
  const gap = Math.min(roomyGap, 100 / Math.max(marks.length, 1))
  const spread = marks.map((mark) => ({ ...mark })).sort((upper, lower) => upper.y - lower.y)
  const lowest = 100 - gap / 2

  spread.forEach((mark, index) => {
    const above = spread[index - 1]

    mark.y = Math.max(mark.y, gap / 2, above ? above.y + gap : 0)
  })

  for (let index = spread.length - 1; index >= 0; index -= 1) {
    const mark = spread[index]
    const below = spread[index + 1]

    mark.y = Math.min(mark.y, below ? below.y - gap : lowest)
  }

  return spread
}

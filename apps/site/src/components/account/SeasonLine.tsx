import { smoothPath } from '../player/chart-geometry'
import type { SeasonRating } from './account-model'

const topY = 3
const drawnHeight = 24

type SeasonLineProps = { ratings: SeasonRating[]; colour: string }

// how the season went at a glance, each line fills its own height
export function SeasonLine({ ratings, colour }: SeasonLineProps) {
  const first = ratings[0]
  const last = ratings.at(-1)

  if (!first || !last || first === last) {
    return null
  }

  const values = ratings.map(({ rating }) => rating)
  const high = Math.max(...values)
  const span = Math.max(high - Math.min(...values), 1)
  const durationMs = Math.max(last.time - first.time, 1)

  const line = smoothPath(
    ratings.map(({ time, rating }) => ({
      x: ((time - first.time) / durationMs) * 100,
      y: topY + ((high - rating) / span) * drawnHeight,
    })),
  )

  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" aria-hidden="true">
      <path d={`${line} L 100 30 L 0 30 Z`} fill={colour} fillOpacity="0.1" />
      <path d={line} fill="none" stroke={colour} strokeWidth="0.125rem" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

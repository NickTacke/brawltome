import type { ChartLine } from './chart-lines'
import type { RatingScale } from './chart-scale'
import { depthOf } from './chart-scale'
import { sampledPath } from './chart-shape'
import { ratingsOf } from './line-shape'

// another season over the one that is open, each from its first game to its last
export function OtherSeason({ line, scale }: { line: ChartLine; scale: RatingScale }) {
  const ratings = ratingsOf(line.points)
  const end = depthOf(ratings.at(-1) ?? 0, scale)

  return (
    <span className="chart-label pointer-events-none absolute inset-0 z-10">
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 size-full overflow-visible"
        aria-hidden="true"
      >
        <path
          d={sampledPath(ratings, (rating) => depthOf(rating, scale))}
          fill="none"
          stroke="var(--color-strong)"
          strokeWidth="0.1875rem"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        className="numeric absolute right-0 rounded bg-ink/80 px-1.5 text-sm font-bold text-strong"
        style={{ bottom: `calc(${100 - end}% + 0.375rem)` }}
      >
        {line.title}
      </span>
    </span>
  )
}

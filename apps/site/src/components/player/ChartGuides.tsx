import { ratingAxisTicks } from './chart-geometry'
import type { ChartShape } from './chart-shape'
import { formatGrouped, ratingBands } from './player-format'

const lowestTierLabelPercent = 92
const edgePercent = 5

export type ToY = (rating: number) => number

type AxisRange = Pick<ChartShape, 'low' | 'high'>

function ticksOf({ low, high }: AxisRange): number[] {
  return ratingAxisTicks(low, high)
}

// the numbers leaving go in the first half and the ones arriving come after, so they never stand among each other
function tickOpacity(tick: number, from: number[], to: number[], progress: number): number {
  if (to.includes(tick)) {
    return from.includes(tick) ? 1 : Math.min(Math.max((progress - 0.25) / 0.6, 0), 1)
  }

  return Math.max(1 - progress * 2, 0)
}

type ChartGuidesProps = { from: AxisRange; to: AxisRange; progress: number; toY: ToY }

export function ChartGuides({ from, to, progress, toY }: ChartGuidesProps) {
  const isInside = (rating: number) => toY(rating) > edgePercent && toY(rating) < 100 - edgePercent
  const [leaving, arriving] = [ticksOf(from), ticksOf(to)]
  const ticks = [...new Set([...leaving, ...arriving])].filter(isInside)
  const tiers = ratingBands.filter(({ rating }) => toY(rating) > 0 && toY(rating) < 100)

  return (
    <>
      {tiers.map(({ name, rating, colour }) => (
        <div
          key={name}
          className="pointer-events-none absolute inset-x-0 border-t border-dashed"
          style={{ top: `${toY(rating)}%`, borderColor: `${colour}55` }}
        >
          {toY(rating) < lowestTierLabelPercent && (
            <span className="absolute top-1 right-0 text-[0.6875rem] leading-none font-bold text-soft">{name}</span>
          )}
        </div>
      ))}
      {ticks.map((tick) => (
        <div
          key={tick}
          className="pointer-events-none absolute inset-x-0 border-t border-line/20"
          style={{ top: `${toY(tick)}%`, opacity: tickOpacity(tick, leaving, arriving, progress) }}
        >
          <span className="absolute -top-1.5 -left-12 w-10 text-right numeric text-[0.6875rem] leading-none text-soft/60">
            {formatGrouped(tick)}
          </span>
        </div>
      ))}
    </>
  )
}

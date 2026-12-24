import type { ChartPart } from './chart-parts'
import { depthOf } from './chart-scale'
import type { ChartShape } from './chart-shape'
import { barsOf } from './line-shape'

const barCount = 72
const smallestHeight = 1
const strength = { resting: 70, lit: 100, dimmed: 28 }

type ChartBarsProps = {
  shape: ChartShape
  // the part that stands out
  lit: ChartPart | null
  // behind the line of another season
  isBehind: boolean
}

function strengthAt(index: number, { lit, isBehind }: ChartBarsProps): number {
  const middle = (index + 0.5) / barCount

  if (lit) {
    return middle >= lit.from && middle < lit.to ? strength.lit : strength.dimmed
  }

  return isBehind ? strength.dimmed : strength.resting
}

// the same bars as the ranks on the stats page: as high as the rating, in the colour of its rank
export function ChartBars(props: ChartBarsProps) {
  const { shape } = props

  return (
    <div className="absolute inset-0 flex items-end gap-0.5 @max-[36rem]:gap-px">
      {barsOf(shape, barCount).map(({ index, rating, colour }) => (
        <span
          key={index}
          className="min-w-0 flex-1 rounded-t-[2px] transition-[background-color] duration-150"
          style={{
            height: `${Math.max(100 - depthOf(rating, shape), smallestHeight)}%`,
            backgroundColor: `color-mix(in oklab, ${colour} ${strengthAt(index, props)}%, var(--color-ink))`,
          }}
        />
      ))}
    </div>
  )
}

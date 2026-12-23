import { smoothPath } from '../player/chart-geometry'
import { tierColour } from '../player/player-format'
import type { ChartPlayer } from './season-chart'

export type LineWeight = 'own' | 'lifted' | 'plain' | 'dimmed'
export type DrawnLine = { player: ChartPlayer; coordinates: Array<{ x: number; y: number }>; weight: LineWeight }

const strokes: Record<LineWeight, { width: string; opacity: number }> = {
  own: { width: '0.21875rem', opacity: 1 },
  lifted: { width: '0.15625rem', opacity: 1 },
  plain: { width: '0.09375rem', opacity: 0.55 },
  dimmed: { width: '0.09375rem', opacity: 0.14 },
}

// the line holds its last elo to the right edge, where its face waits
function heldPath(coordinates: DrawnLine['coordinates']): string {
  const lastY = coordinates.at(-1)?.y ?? 0

  return `${smoothPath(coordinates)} L 100 ${lastY}`
}

function Line({ player, coordinates, weight }: DrawnLine) {
  return (
    <path
      d={heldPath(coordinates)}
      fill="none"
      stroke={tierColour(player.tier)}
      strokeWidth={strokes[weight].width}
      strokeOpacity={strokes[weight].opacity}
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      className="transition-[stroke-opacity]"
    />
  )
}

const drawOrder: LineWeight[] = ['dimmed', 'plain', 'own', 'lifted']

export function SeasonLines({ lines }: { lines: DrawnLine[] }) {
  const backToFront = [...lines].sort(
    (below, above) => drawOrder.indexOf(below.weight) - drawOrder.indexOf(above.weight),
  )

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full overflow-visible"
      aria-hidden="true"
    >
      {backToFront.map((line) => (
        <Line key={line.player.brawlhallaId} {...line} />
      ))}
    </svg>
  )
}

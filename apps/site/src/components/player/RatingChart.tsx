import { useMemo } from 'react'
import { formatDayAndMonth } from '../../lib'
import { ChartCurve } from './ChartCurve'
import { ChartGuides } from './ChartGuides'
import { ChartReadout } from './ChartReadout'
import type { DayMark } from './chart-geometry'
import { dayMarks, knotsOf, placePoints, ratingRange } from './chart-geometry'
import type { ChartShape } from './chart-shape'
import { curvePath, ratingsAlong, sampledPath } from './chart-shape'
import { formatGrouped, tierColour } from './player-format'
import type { ChartPoint } from './rating-seasons'
import { highestPoint, lastPoint } from './rating-seasons'
import { useChartPointer } from './use-chart-pointer'
import { useShapeGlide } from './use-shape-glide'

const markerLabelGap = { x: 0.14, y: 12 }

type MarkerProps = { x: number; y: number; colour: string; label: string; isBelow?: boolean; isFaded?: boolean }

function markerAlignment(x: number): string {
  if (x > 0.86) {
    return 'right-0'
  }

  return x < 0.14 ? 'left-0' : '-translate-x-1/2'
}

function Marker({ x, y, colour, label, isBelow = false, isFaded = false }: MarkerProps) {
  return (
    <div
      className={`pointer-events-none absolute transition-opacity duration-200 motion-reduce:transition-none ${isFaded ? 'opacity-0' : ''}`}
      style={{ left: `${x * 100}%`, top: `${y}%` }}
    >
      <div
        className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-ink"
        style={{ backgroundColor: colour }}
      />
      <div
        className={`absolute w-max numeric text-xs font-semibold text-strong ${isBelow ? 'top-2.5' : 'bottom-2.5'} ${markerAlignment(x)}`}
      >
        {label}
      </div>
    </div>
  )
}

type Placed = { points: ChartPoint[]; places: number[] }

// the last rating rides on the end of the line, and the peak shows up once the line stands still
function Markers({ points, places, shape, toY, isMoving, isRead }: Placed & MarkersState) {
  const peak = highestPoint(points)
  const last = lastPoint(points)
  const peakX = places[points.indexOf(peak)]
  const peakY = toY(peak.rating)
  const endY = toY(shape.ratings.at(-1) ?? last.rating)
  const isApart = 1 - peakX > markerLabelGap.x || Math.abs(endY - peakY) > markerLabelGap.y

  return (
    <>
      {last !== peak && (
        <Marker
          x={peakX}
          y={peakY}
          colour={tierColour(peak.tier)}
          label={formatGrouped(peak.rating)}
          isFaded={isMoving || isRead}
        />
      )}
      <Marker
        x={1}
        y={endY}
        colour={tierColour(last.tier)}
        label={isApart || last === peak ? formatGrouped(last.rating) : ''}
        isBelow={last !== peak}
        isFaded={isRead}
      />
    </>
  )
}

type MarkersState = { shape: ChartShape; toY: (rating: number) => number; isMoving: boolean; isRead: boolean }

function DayLabels({ marks }: { marks: DayMark[] }) {
  return (
    <div className="relative mt-2 ml-12 h-4 numeric text-xs text-soft">
      {marks.map(({ time, x }) => (
        <span
          key={time}
          className={`chart-label absolute whitespace-nowrap ${x > 0.92 ? '-translate-x-full' : ''}`}
          style={{ left: `${x * 100}%` }}
        >
          {formatDayAndMonth(time)}
        </span>
      ))}
    </div>
  )
}

function DayTicks({ marks }: { marks: DayMark[] }) {
  return marks
    .filter(({ x }) => x > 0)
    .map(({ time, x }) => (
      <div
        key={time}
        className="chart-label pointer-events-none absolute -bottom-1.5 h-1.5 w-px bg-line"
        style={{ left: `${x * 100}%` }}
      />
    ))
}

export type TimeSpan = { from: number; to: number }

// from the point the first of its games was counted from, to the last one it saw
function litPart({ points, places }: Placed, span: TimeSpan | null): TimeSpan | null {
  const lastBefore = span ? points.findLastIndex(({ time }) => time < span.from) : -1
  const end = span ? points.findLastIndex(({ time }) => time <= span.to) : -1

  return lastBefore === -1 || end <= lastBefore ? null : { from: places[lastBefore], to: places[end] }
}

type RatingChartProps = { label: string; points: ChartPoint[]; litSpan: TimeSpan | null; heightClass: string }

export function RatingChart({ label, points, litSpan, heightClass }: RatingChartProps) {
  const { places, knots, target } = useMemo(() => {
    const placed = placePoints(points)
    const joined = knotsOf(points, placed)

    return { places: placed, knots: joined, target: { ratings: ratingsAlong(joined), ...ratingRange(points) } }
  }, [points])

  const { from, to, progress, shape } = useShapeGlide(target)
  const { pointed, handlers } = useChartPointer(places)
  const toY = (rating: number) => 100 - ((rating - shape.low) / (shape.high - shape.low)) * 100
  const isMoving = progress < 1
  const marks = dayMarks(points, places)
  const point = points[pointed.index]
  const path = isMoving ? sampledPath(shape.ratings, toY) : curvePath(knots, toY)

  return (
    // the marker at the end needs room where the closed section cuts off its sides
    <div className="min-w-0 max-md:pr-1.5">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys step through the points */}
      <div
        role="img"
        aria-label={label}
        tabIndex={0}
        className={`relative ml-12 touch-pan-y border-b border-line/70 outline-offset-8 ${heightClass}`}
        {...handlers}
      >
        <ChartGuides from={from} to={to} progress={progress} toY={toY} />
        <ChartCurve path={path} toY={toY} high={shape.high} lit={litPart({ points, places }, litSpan)} />
        <DayTicks marks={marks} />
        <Markers {...{ points, places, shape, toY, isMoving }} isRead={pointed.isShown} />
        <ChartReadout
          {...pointed}
          point={point}
          previous={points[pointed.index - 1]}
          x={places[pointed.index] * 100}
          y={toY(point.rating)}
        />
      </div>
      <DayLabels marks={marks} />
    </div>
  )
}

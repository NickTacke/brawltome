import { useMemo } from 'react'
import { formatGrouped } from '../player-format'
import type { ChartPoint } from '../rating-seasons'
import { lastPoint } from '../rating-seasons'
import { ChartBars } from './ChartBars'
import { ChartGuides } from './ChartGuides'
import type { ChartLine } from './chart-lines'
import { hasGraph } from './chart-lines'
import type { ChartPart } from './chart-parts'
import { depthOf, scaleOf } from './chart-scale'
import type { ChartShape } from './chart-shape'
import type { PartsByWidth } from './chart-widths'
import { chartWidths } from './chart-widths'
import { ratingAt, shapeOf } from './line-shape'
import { OtherSeason } from './OtherSeason'
import { PartCard, partWords } from './PartCard'
import { PartLabels } from './PartLabels'
import { usePointedPart } from './use-pointed-part'
import { useShapeGlide } from './use-shape-glide'

type RatingChartProps = {
  line: ChartLine
  parts: PartsByWidth
  // drawn over it to compare
  other: ChartLine | null
  countMatches: (part: ChartPart) => number
  // whether there are matches that aren't loaded yet
  isCountOpen: boolean
  // whether the player has any, in this season or another
  hasMatches: boolean
  picked: ChartPart | null
  onPick: (part: ChartPart) => void
}

function highestDepth(shape: ChartShape, { from, to }: ChartPart): number {
  const edges = [from, (from + to) / 2, to].map((x) => ratingAt(shape.ratings, x))

  return depthOf(Math.max(...edges), shape)
}

// a season without a graph is compared by its peak, the one rating of it that has no day
function comparedPoints({ points, totals }: ChartLine): ChartPoint[] {
  return hasGraph({ points }) ? points : points.map((point) => ({ ...point, rating: totals.peak }))
}

function hintFor(count: number, isTouch: boolean): string | null {
  if (count === 0) {
    return null
  }

  return isTouch ? 'Tap again to see the matches' : 'Click to see the matches'
}

export function RatingChart(props: RatingChartProps) {
  const { line, parts, other, countMatches, isCountOpen, hasMatches, picked, onPick } = props

  const target = useMemo(
    () => shapeOf(line.points, scaleOf(other ? [...line.points, ...comparedPoints(other)] : line.points)),
    [line, other],
  )

  const { shape } = useShapeGlide(target)

  function pick(part: ChartPart) {
    if (countMatches(part) > 0) {
      onPick(part)
    }
  }

  const { part, element, cardPlace, isTouch, place, handlers } = usePointedPart(parts, pick)
  const last = part && line.points.findLast(({ time }) => time <= part.end)
  const count = part ? countMatches(part) : 0
  // a picked part heads the matches under the graph with its days
  const hasCard = part?.key !== picked?.key
  const labels = { countMatches, isCountOpen, hasMatches, pickedKey: picked?.key ?? null, onPick: pick }

  return (
    <div className="@container ml-16">
      <div
        ref={element}
        role="slider"
        aria-label={`Days of ${line.title}`}
        aria-valuemin={0}
        aria-valuemax={place.last}
        aria-valuenow={place.now}
        aria-valuetext={part && last ? partWords(part, last) : `${formatGrouped(lastPoint(line.points).rating)} Elo`}
        tabIndex={0}
        className={`relative mt-3 h-49 touch-pan-y outline-offset-8 ${count > 0 ? 'cursor-pointer' : ''}`}
        {...handlers}
      >
        <ChartGuides scale={shape} />
        <ChartBars shape={shape} lit={part ?? picked} isBehind={other !== null} />
        {other && <OtherSeason line={other} team={line.partner} scale={shape} />}
        {part && last && hasCard && (
          <PartCard
            part={part}
            last={last}
            depth={highestDepth(shape, part)}
            place={cardPlace}
            hint={hintFor(count, isTouch)}
            isTouch={isTouch}
          />
        )}
      </div>
      {chartWidths.map(({ name, labelsClassName }) => (
        <PartLabels key={name} parts={parts[name]} {...labels} className={labelsClassName} />
      ))}
    </div>
  )
}

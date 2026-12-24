import { useMemo } from 'react'
import { formatGrouped } from '../player-format'
import { lastPoint } from '../rating-seasons'
import { ChartBars } from './ChartBars'
import { ChartGuides } from './ChartGuides'
import type { ChartLine } from './chart-lines'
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
  picked: ChartPart | null
  onPick: (part: ChartPart) => void
}

function highestDepth(shape: ChartShape, { from, to }: ChartPart): number {
  const edges = [from, (from + to) / 2, to].map((x) => ratingAt(shape.ratings, x))

  return depthOf(Math.max(...edges), shape)
}

function hintFor(count: number): string | null {
  return count > 0 ? 'Click to see the matches' : null
}

export function RatingChart({ line, parts, other, countMatches, isCountOpen, picked, onPick }: RatingChartProps) {
  const target = useMemo(
    () => shapeOf(line.points, scaleOf(other ? [...line.points, ...other.points] : line.points)),
    [line, other],
  )

  const { shape } = useShapeGlide(target)

  function pick(part: ChartPart) {
    if (countMatches(part) > 0) {
      onPick(part)
    }
  }

  const { part, element, cardPlace, place, handlers } = usePointedPart(parts, pick)
  const last = part && line.points.findLast(({ time }) => time <= part.end)
  const count = part ? countMatches(part) : 0
  // the matches of a picked part are listed right where its card would stand
  const hasCard = part?.key !== picked?.key
  const labels = { countMatches, isCountOpen, pickedKey: picked?.key ?? null, onPick: pick }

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
        className={`relative mt-3 h-56 touch-pan-y outline-offset-8 ${count > 0 ? 'cursor-pointer' : ''}`}
        {...handlers}
      >
        <ChartGuides scale={shape} />
        <ChartBars shape={shape} lit={part ?? picked} isBehind={other !== null} />
        {other && <OtherSeason line={other} scale={shape} />}
        {part && last && hasCard && (
          <PartCard part={part} last={last} depth={highestDepth(shape, part)} place={cardPlace} hint={hintFor(count)} />
        )}
      </div>
      {chartWidths.map(({ name, labelsClassName }) => (
        <PartLabels key={name} parts={parts[name]} {...labels} className={labelsClassName} />
      ))}
    </div>
  )
}

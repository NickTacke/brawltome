import { FilterSelect } from '../FilterSelect'
import { knotsOf, placePoints } from './chart-geometry'
import type { ChartLine } from './chart-lines'
import { curvePath } from './chart-shape'
import { formatGrouped, rankBanner, tierColour, winPercent, winRateColour } from './player-format'
import type { ChartPoint } from './rating-seasons'
import { shownLines } from './rating-seasons'

function TileLine({ points, colour }: { points: ChartPoint[]; colour: string }) {
  const ratings = points.map((point) => point.rating)
  const low = Math.min(...ratings)
  const span = Math.max(Math.max(...ratings) - low, 1)
  const toY = (rating: number) => 28 - ((rating - low) / span) * 26

  return (
    <svg
      viewBox="0 0 100 30"
      preserveAspectRatio="none"
      className="pointer-events-none absolute right-0 bottom-3 h-9 w-[30%] opacity-80 transition-opacity duration-150 group-hover:opacity-100 @max-[14rem]:hidden"
      aria-hidden="true"
    >
      <path
        d={curvePath(knotsOf(points, placePoints(points)), toY)}
        fill="none"
        stroke={colour}
        strokeOpacity="0.7"
        strokeWidth="0.09375rem"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function LineTile({ line, isSelected, onSelect }: { line: ChartLine; isSelected: boolean; onSelect: () => void }) {
  const { totals } = line
  const percent = winPercent(totals.wins, totals.games)
  const colour = tierColour(totals.tier)

  return (
    <button
      type="button"
      aria-pressed={isSelected}
      onClick={onSelect}
      className="group @container relative flex min-w-0 cursor-pointer items-center gap-2.5 pb-1.5 text-left"
    >
      <img
        src={rankBanner(totals.tier)}
        alt=""
        className="h-[3.25rem] w-[2.375rem] shrink-0 object-contain transition-transform duration-150 group-hover:scale-110 motion-reduce:group-hover:scale-100"
      />
      <span className="relative min-w-0">
        <span
          className={`block truncate text-xs font-bold transition-colors ${isSelected ? 'text-strong' : 'text-soft group-hover:text-strong'}`}
        >
          {line.title}
        </span>
        <span className="block text-xl leading-tight font-bold tracking-tight text-strong">
          {formatGrouped(totals.peak)}
        </span>
        <span className="block numeric text-xs whitespace-nowrap text-soft">
          <span className={`font-bold ${winRateColour(percent)}`}>{percent.toFixed(0)}%</span> of{' '}
          {formatGrouped(totals.games)}
        </span>
      </span>
      {line.points.length > 1 && <TileLine points={line.points} colour={colour} />}
      <span
        className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-opacity duration-150 ${isSelected ? '' : 'opacity-0 group-hover:opacity-60'}`}
        style={{ backgroundColor: `color-mix(in srgb, ${colour} 70%, var(--color-ink))` }}
        aria-hidden="true"
      />
    </button>
  )
}

type LineTilesProps = {
  lines: ChartLine[]
  // what the menu with the rest is called
  restLabel: string
  selectedId: string
  onSelect: (id: string) => void
}

export function LineTiles({ lines, restLabel, selectedId, onSelect }: LineTilesProps) {
  const shown = shownLines(lines, selectedId)
  const rest = lines.filter((line) => !shown.includes(line)).map(({ id, title }) => ({ value: id, label: title }))

  return (
    <div className="mt-1 flex flex-wrap items-center justify-end gap-x-6 gap-y-1">
      <div
        data-line-picker
        className="grid min-w-0 flex-1 basis-full grid-cols-2 gap-x-6 gap-y-2 sm:basis-0 sm:grid-cols-4"
      >
        {shown.map((line) => (
          <LineTile key={line.id} line={line} isSelected={line.id === selectedId} onSelect={() => onSelect(line.id)} />
        ))}
      </div>
      {rest.length > 0 && (
        <FilterSelect
          label={restLabel}
          value=""
          options={rest}
          placeholder={restLabel}
          isLabelHidden
          onChange={onSelect}
        />
      )}
    </div>
  )
}

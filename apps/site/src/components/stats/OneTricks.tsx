import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { SectionHead } from './SectionHead'
import type { LegendStats, RegionChoice } from './stats-data'
import { stats } from './stats-data'

const fewestMains = 20
const stepPoints = 5
const labelEvery = 4

function oneTrickPoints(legend: LegendStats): number {
  return (legend.oneTricks / legend.mains) * 100
}

function columnsOf(legends: LegendStats[]): Array<{ from: number; legends: LegendStats[] }> {
  const steps = legends.map((legend) => Math.floor(oneTrickPoints(legend) / stepPoints))
  const first = Math.min(...steps)

  return Array.from({ length: Math.max(...steps) - first + 1 }, (_, index) => ({
    from: (first + index) * stepPoints,
    legends: legends.filter((_legend, position) => steps[position] === first + index),
  }))
}

const columns = columnsOf(stats.legends.filter(({ mains }) => mains >= fewestMains))

export function OneTricks({ region, onSelect }: { region: RegionChoice; onSelect: (key: string) => void }) {
  const [hovered, setHovered] = useState<LegendStats | null>(null)

  return (
    <section>
      <SectionHead title="One-tricks">
        {hovered
          ? `${Math.round(oneTrickPoints(hovered))}% of ${hovered.name} mains`
          : `${region === 'all' ? '' : 'Global, '}80% of games on one legend`}
      </SectionHead>
      <p className="mt-2 text-soft">
        <span className="numeric text-[2.75rem] leading-none font-bold tracking-tight text-strong">
          {Math.round(stats.oneTrickShare * 100)}%
        </span>{' '}
        of Platinum and Diamond players, by main
      </p>
      <div className="mt-3 flex items-end gap-0.5 border-b border-line pb-0.5" onMouseLeave={() => setHovered(null)}>
        {columns.map((column) => (
          <div key={column.from} className="flex min-w-0 flex-1 flex-col-reverse gap-0.5">
            {column.legends.map((legend) => (
              <button
                key={legend.key}
                type="button"
                aria-label={legend.name}
                onClick={() => onSelect(legend.key)}
                onMouseEnter={() => setHovered(legend)}
                className="hover:brightness-115"
              >
                <img
                  src={legendAvatarUrl(legend.key)}
                  alt=""
                  loading="lazy"
                  className="aspect-square w-full rounded-[0.25rem] bg-raised object-cover"
                />
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="numeric mt-1 flex gap-0.5 text-xs text-soft">
        {columns.map((column, index) => (
          <span key={column.from} className="min-w-0 flex-1 whitespace-nowrap">
            {index % labelEvery === 0 ? `${column.from}%` : ''}
          </span>
        ))}
      </div>
    </section>
  )
}

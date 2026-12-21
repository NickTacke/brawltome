import type { ReactNode } from 'react'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import type { LegendStats, RegionChoice } from './stats-data'
import {
  coveredRegions,
  isEdgeClear,
  isRegionFavourite,
  legendShare,
  legendsByShare,
  percent,
  points,
  stats,
} from './stats-data'

const tallestColumnRem = 6

function Figure({ label, value, detail, colour }: { label: string; value: string; detail: string; colour: string }) {
  return (
    <div>
      <div className={statLabel}>{label}</div>
      <div className={`numeric mt-1 text-4xl leading-none font-bold tracking-tight ${colour}`}>{value}</div>
      <div className="numeric mt-1.5 text-sm text-soft">{detail}</div>
    </div>
  )
}

export function LegendFigures({ legend, region }: { legend: LegendStats; region: RegionChoice }) {
  const place = legendsByShare(region).indexOf(legend) + 1
  const edgeColour = legend.winEdge > 0 ? 'text-emerald-400' : 'text-red-400'

  return (
    <div className="flex gap-10">
      <Figure
        label="Pick rate"
        value={percent(legendShare(legend, region))}
        detail={`${place} of ${stats.legends.length}`}
        colour="text-strong"
      />
      <Figure
        label="Win rate vs usual"
        value={points(legend.winEdge)}
        detail={`± ${(legend.winEdgeMargin * 100).toFixed(1)}`}
        colour={isEdgeClear(legend) ? edgeColour : 'text-soft'}
      />
    </div>
  )
}

export function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className={`${statLabel} mb-2`}>{label}</div>
      {children}
    </div>
  )
}

export function RegionColumns({ legend }: { legend: LegendStats }) {
  const highest = Math.max(...coveredRegions.map((region) => legend.regionShare[region]), 0.001)

  return (
    <div className="flex items-end gap-3">
      {coveredRegions.map((region) => {
        const share = legend.regionShare[region]
        const isFavourite = isRegionFavourite(legend, region)

        return (
          <div key={region} className="flex w-16 flex-col items-center">
            <span className={`numeric text-sm font-bold ${isFavourite ? 'text-strong' : 'text-soft'}`}>
              {percent(share)}
            </span>
            <span
              className={`mt-1 w-full rounded-t-[0.1875rem] ${isFavourite ? 'bg-primary' : 'bg-primary/40'}`}
              style={{ height: `${Math.max(0.125, (share / highest) * tallestColumnRem)}rem` }}
            />
            <span className="mt-2 flex h-6 items-center justify-center">{regionOption(region)?.flag}</span>
          </div>
        )
      })}
    </div>
  )
}

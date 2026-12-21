import { useState } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import { widePage } from './BoardView'
import { LegendTile } from './LegendTile'
import type { RankedRegion } from './regions'
import { statsRegions } from './regions'
import { StatsHeading } from './StatsControls'
import { Swarm } from './Swarm'
import type { LegendStats } from './stats-data'
import { elsewhereShare, isRegionFavourite, percent, regionLift, stats } from './stats-data'

const widestLift = Math.log2(3)

function liftPosition(lift: number): number {
  return 0.5 + Math.max(-1, Math.min(1, Math.log2(Math.max(lift, 0.05)) / widestLift)) / 2.04
}

function RegionTabs({ region, onRegion }: { region: RankedRegion; onRegion: (region: RankedRegion) => void }) {
  return (
    <div className="grid grid-cols-9 border-b border-line">
      {statsRegions.map((key) => {
        const option = regionOption(key)
        const isActive = key === region

        return (
          <button
            key={key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onRegion(key)}
            className={`-mb-px flex h-14 items-center justify-center gap-3 border-b-2 text-sm font-semibold transition-colors ${isActive ? 'border-strong text-strong' : 'border-transparent text-soft hover:text-text'}`}
          >
            {option?.flag}
            {option?.label}
          </button>
        )
      })}
    </div>
  )
}

function Favourite({ legend, region, isFirst }: { legend: LegendStats; region: RankedRegion; isFirst: boolean }) {
  return (
    <div className="flex items-end gap-5">
      <img
        src={legendAvatarUrl(legend.key)}
        alt=""
        className={`${isFirst ? 'size-[14rem]' : 'size-[9rem]'} rounded-xl bg-raised object-cover`}
      />
      <div className="min-w-0">
        <div
          className={`numeric leading-none font-bold tracking-tight text-strong ${isFirst ? 'text-7xl' : 'text-4xl'}`}
        >
          ×{regionLift(legend, region).toFixed(1)}
        </div>
        <div className="mt-2 text-xl font-bold text-strong">{legend.name}</div>
        <div className="numeric mt-1 text-sm text-soft">
          {percent(legend.regionShare[region])} here, {percent(elsewhereShare(legend, region))} elsewhere
        </div>
      </div>
    </div>
  )
}

export function RegionView() {
  const [region, setRegion] = useState<RankedRegion>('EU')
  const byLift = [...stats.legends].sort((left, right) => regionLift(right, region) - regionLift(left, region))
  const favourites = byLift.filter((legend) => isRegionFavourite(legend, region)).slice(0, 4)
  const mostPicked = [...stats.legends].sort((left, right) => right.regionShare[region] - left.regionShare[region])
  const shown = favourites.length > 0 ? favourites : mostPicked.slice(0, 4)
  const topShare = mostPicked[0]?.regionShare[region] ?? 1

  const items = mostPicked.map((legend) => ({
    key: legend.key,
    position: liftPosition(regionLift(legend, region)),
    sizeRem: 2.9,
    node: (
      <LegendTile
        legend={legend}
        tone={{
          value: percent(legend.regionShare[region]),
          frame: `color-mix(in oklab, var(--color-primary) ${Math.round((legend.regionShare[region] / topShare) * 80)}%, var(--color-raised))`,
          brightness: isRegionFavourite(legend, region) ? 1 : 0.55,
        }}
      />
    ),
  }))

  return (
    <div className={widePage}>
      <StatsHeading />
      <div className="mt-5">
        <RegionTabs region={region} onRegion={setRegion} />
      </div>
      <div className="mt-8 flex min-h-[14rem] items-end justify-between gap-8">
        {shown.map((legend, index) => (
          <Favourite key={legend.key} legend={legend} region={region} isFirst={index === 0} />
        ))}
      </div>
      <div className="mt-10">
        <Swarm items={items} />
        <div className={`mt-2 grid grid-cols-3 border-t border-line pt-2 ${statLabel}`}>
          <span>Picked less here</span>
          <span className="text-center">Same as elsewhere</span>
          <span className="text-right">Picked more here</span>
        </div>
      </div>
    </div>
  )
}

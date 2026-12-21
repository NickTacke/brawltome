import { CloseCircle } from '@solar-icons/react'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import { hasOneTrickShare, oneTrickShare, wholePercent } from './legend-metrics'
import type { LegendStats, RegionChoice } from './stats-data'
import {
  coveredRegions,
  isChangeClear,
  isEdgeClear,
  legendShare,
  percent,
  points,
  shareChange,
  stats,
} from './stats-data'

function Figure({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <div>
      <div className={statLabel}>{label}</div>
      <div className="numeric mt-1 text-2xl leading-none font-bold tracking-tight text-strong">{children}</div>
      <div className="numeric mt-1 text-xs text-soft">{note}</div>
    </div>
  )
}

function Signed({ value, isClear }: { value: number; isClear: boolean }) {
  if (!isClear) {
    return <span className="text-soft">Same</span>
  }

  return <span className={value > 0 ? 'text-emerald-400' : 'text-red-400'}>{points(value)}</span>
}

function margin(value: number): string {
  return `± ${(value * 100).toFixed(1)}`
}

function RegionShares({ legend }: { legend: LegendStats }) {
  const highest = Math.max(...coveredRegions.map((key) => legend.regionShare[key]), 0.001)

  return (
    <div>
      <div className={`${statLabel} mb-1`}>Pick rate by region</div>
      {coveredRegions.map((key) => (
        <div key={key} className="flex h-6 items-center gap-3 text-sm">
          {regionOption(key)?.flag}
          <span className="h-2 flex-1">
            <span
              className="block h-full rounded-[0.125rem] bg-primary/70"
              style={{ width: `${(legend.regionShare[key] / highest) * 100}%` }}
            />
          </span>
          <span className="numeric w-12 text-right font-bold text-strong">{percent(legend.regionShare[key])}</span>
        </div>
      ))}
    </div>
  )
}

type LegendDetailProps = { legend: LegendStats; region: RegionChoice; onClose: () => void }

export function LegendDetail({ legend, region, onClose }: LegendDetailProps) {
  const lastSeason = `S${stats.season - 1}`

  return (
    <div className="relative grid items-start gap-x-10 gap-y-4 pr-8 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-14">
      <div className="flex items-center gap-3">
        <img src={legendAvatarUrl(legend.key)} alt="" className="size-16 rounded-md bg-raised object-cover" />
        <div>
          <div className="text-lg leading-tight font-bold text-strong">{legend.name}</div>
          <div className="mt-1 flex gap-1">
            {legend.weapons.map((weapon) => (
              <img key={weapon} src={`/images/weapons/${weapon}.svg`} alt={weapon} title={weapon} className="size-7" />
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-12 gap-y-4">
        <Figure label="Pick rate" note={`${percent(legend.lastSeason[region].last)} in ${lastSeason}`}>
          {percent(legendShare(legend, region))}
        </Figure>
        <Figure label={`Since ${lastSeason}`} note={margin(legend.lastSeason[region].margin)}>
          <Signed value={shareChange(legend, region)} isClear={isChangeClear(legend, region)} />
        </Figure>
        {isEdgeClear(legend) && (
          <Figure label="Wins vs usual" note={margin(legend.winEdgeMargin)}>
            <Signed value={legend.winEdge} isClear />
          </Figure>
        )}
        {hasOneTrickShare(legend) && (
          <Figure label="One-tricks" note={`of ${legend.mains} mains`}>
            {wholePercent(oneTrickShare(legend))}
          </Figure>
        )}
      </div>
      <RegionShares legend={legend} />
      <button
        type="button"
        aria-label="Close details"
        onClick={onClose}
        className="absolute top-0 right-0 text-soft transition-colors hover:text-strong"
      >
        <CloseCircle className="size-6" aria-hidden="true" />
      </button>
    </div>
  )
}

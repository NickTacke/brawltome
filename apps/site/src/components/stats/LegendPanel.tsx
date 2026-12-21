import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import type { LegendStats, RegionChoice } from './stats-data'
import {
  coveredRegions,
  isChangeClear,
  isEdgeClear,
  legendShare,
  legendsByShare,
  percent,
  pickRegion,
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
      <div className={`${statLabel} mb-1.5`}>Pick rate by region</div>
      {coveredRegions.map((key) => (
        <div key={key} className="flex h-7 items-center gap-3 text-sm">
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

type LegendPanelProps = { legend: LegendStats; region: RegionChoice; onClose: () => void }

export function LegendPanel({ legend, region, onClose }: LegendPanelProps) {
  const shown = pickRegion(region)
  const place = legendsByShare(shown).indexOf(legend) + 1

  return (
    <section className="space-y-5">
      <div className="flex items-start gap-4">
        <img src={legendAvatarUrl(legend.key)} alt="" className="size-24 rounded-lg bg-raised object-cover" />
        <div className="min-w-0 flex-1">
          <h2 className="text-3xl leading-tight font-bold tracking-tight text-strong">{legend.name}</h2>
          <div className="mt-1.5 flex gap-1.5">
            {legend.weapons.map((weapon) => (
              <img key={weapon} src={`/images/weapons/${weapon}.svg`} alt={weapon} title={weapon} className="size-9" />
            ))}
          </div>
        </div>
        <button type="button" aria-label="Close" onClick={onClose} className="text-soft hover:text-strong">
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-2 gap-x-6 gap-y-5">
        <Figure label="Pick rate" note={`${place} of ${stats.legends.length}`}>
          {percent(legendShare(legend, shown))}
        </Figure>
        <Figure label={`Since Season ${stats.season - 1}`} note={margin(legend.lastSeason[shown].margin)}>
          <Signed value={shareChange(legend, shown)} isClear={isChangeClear(legend, shown)} />
        </Figure>
        <Figure label="Win rate vs usual" note={margin(legend.winEdgeMargin)}>
          <Signed value={legend.winEdge} isClear={isEdgeClear(legend)} />
        </Figure>
        <Figure label="One-tricks" note={`of ${legend.mains} mains`}>
          {legend.mains > 0 ? `${Math.round((legend.oneTricks / legend.mains) * 100)}%` : '–'}
        </Figure>
      </div>
      <RegionShares legend={legend} />
    </section>
  )
}

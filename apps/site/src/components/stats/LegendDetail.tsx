import { CloseCircle } from '@solar-icons/react'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import { hasOneTrickShare, oneTrickShare } from './legend-metrics'
import type { LegendStats, RegionChoice } from './stats-data'
import { coveredRegions, hasEnoughGames, isChangeClear, legendShare, percent, winRateNote } from './stats-data'

function wholePercent(share: number): string {
  return `${Math.round(share * 100)}%`
}

function Figure({ label, note, children }: { label: string; note: string; children: ReactNode }) {
  return (
    <div>
      <div className={statLabel}>{label}</div>
      <div className="numeric mt-1 text-2xl leading-none font-bold tracking-tight text-strong">{children}</div>
      <div className="numeric mt-1.5 text-xs text-soft">{note}</div>
    </div>
  )
}

function RegionShares({ legend }: { legend: LegendStats }) {
  const regions = coveredRegions.toSorted((left, right) => legend.regionShare[right] - legend.regionShare[left])
  const highest = Math.max(...regions.map((key) => legend.regionShare[key]), 0.001)

  return (
    <div className="w-full max-w-80">
      <div className={`${statLabel} mb-1`}>Pick rate in the biggest regions</div>
      {regions.map((key) => (
        <div key={key} className="flex h-6 items-center gap-3 text-sm">
          {regionOption(key)?.flag}
          <span className="w-20 font-semibold text-text">{regionOption(key)?.label}</span>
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
  const last = percent(legend.lastSeason[region].last)

  return (
    <div className="relative flex flex-wrap items-start gap-x-10 gap-y-4 pr-8">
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
      <Figure label="Pick rate" note={isChangeClear(legend, region) ? `was ${last}` : 'same as last season'}>
        {percent(legendShare(legend, region))}
      </Figure>
      <Figure label="Win rate" note={winRateNote(legend)}>
        <span className={hasEnoughGames(legend) ? '' : 'text-soft'}>{wholePercent(legend.winRate)}</span>
      </Figure>
      {hasOneTrickShare(legend) && (
        <Figure label="One-tricks" note={`of ${legend.mains} mains`}>
          {wholePercent(oneTrickShare(legend))}
        </Figure>
      )}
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

import { CloseCircle } from '@solar-icons/react'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { legendDisplayName } from '../home/legend-display-name'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import type { LegendStats, SeasonLegends } from './season-legends'
import {
  changeIn,
  fromTo,
  hasEnoughGames,
  isChangeClear,
  legendShare,
  percent,
  scopeFor,
  winRateNote,
} from './season-legends'
import type { RegionChoice } from './stats-regions'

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
  const regions = legend.picks
    .filter(({ scope }) => scope !== 'all')
    .toSorted((left, right) => right.share - left.share)

  const highest = Math.max(...regions.map(({ share }) => share), 0.001)

  // one region alone has nothing to compare with
  if (regions.length < 2) {
    return null
  }

  return (
    <div className="w-full max-w-80">
      <div className={`${statLabel} mb-1`}>Pick rate by region</div>
      {regions.map(({ scope, share }) => (
        <div key={scope} className="flex h-6 items-center gap-3 text-sm">
          {regionOption(scope)?.flag}
          <span className="w-20 font-semibold text-text">{regionOption(scope)?.label}</span>
          <span className="h-2 flex-1">
            <span
              className="block h-full rounded-[0.125rem] bg-primary/70"
              style={{ width: `${(share / highest) * 100}%` }}
            />
          </span>
          <span className="numeric w-12 text-right font-bold text-strong">{percent(share)}</span>
        </div>
      ))}
    </div>
  )
}

type LegendDetailProps = { season: SeasonLegends; legend: LegendStats; region: RegionChoice; onClose: () => void }

export function LegendDetail({ season, legend, region, onClose }: LegendDetailProps) {
  const pickScope = scopeFor(season.scopes, region)
  const changeScope = scopeFor(season.changeScopes, region)
  const change = changeIn(legend, changeScope)

  return (
    <div className="relative flex flex-wrap items-start gap-x-10 gap-y-4 pr-8">
      <div className="flex items-center gap-3">
        <img src={legendAvatarUrl(legend.legendNameKey)} alt="" className="size-16 rounded-md bg-raised object-cover" />
        <div>
          <div className="text-lg leading-tight font-bold text-strong">{legendDisplayName(legend.legendNameKey)}</div>
          <div className="mt-1 flex gap-1">
            {legend.weapons.map((weapon) => (
              <img key={weapon} src={`/images/weapons/${weapon}.svg`} alt={weapon} title={weapon} className="size-7" />
            ))}
          </div>
        </div>
      </div>
      <Figure label={pickScope === region ? 'Pick rate' : 'Global pick rate'} note="this season">
        {percent(legendShare(legend, pickScope))}
      </Figure>
      {change && (
        <Figure
          label={changeScope === region ? 'Since last season' : 'Global since last season'}
          note={isChangeClear(change) ? 'among the same players' : 'same players, too close to call'}
        >
          {fromTo(change)}
        </Figure>
      )}
      <Figure label={region === 'all' ? 'Win rate' : 'Global win rate'} note={winRateNote(legend)}>
        <span className={hasEnoughGames(legend) ? '' : 'text-soft'}>{wholePercent(legend.winRate)}</span>
      </Figure>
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

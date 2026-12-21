import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { statLabel } from '../player/player-styles'
import { regionOption } from '../regions'
import type { BoardFilter } from './board-tone'
import { shareFor } from './board-tone'
import { statsRegions } from './regions'
import type { LegendStats } from './stats-data'
import { eloBandLabels, isEdgeClear, isRegionFavourite, legendByKey, percent, points, stats } from './stats-data'

const fewestSharedPlayers = 20

function Figure({
  label,
  value,
  detail,
  colour = 'text-strong',
}: {
  label: string
  value: string
  detail: string
  colour?: string
}) {
  return (
    <div>
      <div className={statLabel}>{label}</div>
      <div className={`numeric mt-1 text-4xl leading-none font-bold tracking-tight ${colour}`}>{value}</div>
      <div className="numeric mt-1.5 text-sm text-soft">{detail}</div>
    </div>
  )
}

export function LegendFigures({ legend, filter }: { legend: LegendStats; filter: BoardFilter }) {
  const share = shareFor(legend, filter)
  const place = stats.legends.filter((other) => shareFor(other, filter) > share).length + 1
  const edgeColour = legend.winEdge > 0 ? 'text-emerald-400' : 'text-red-400'
  const isClear = isEdgeClear(legend)

  return (
    <div className="flex gap-10">
      <Figure label="Pick rate" value={percent(share)} detail={`${place} of ${stats.legends.length}`} />
      <Figure
        label="Win rate vs usual"
        value={points(legend.winEdge)}
        detail={isClear ? `± ${(legend.winEdgeMargin * 100).toFixed(1)}` : 'Too close to call'}
        colour={isClear ? edgeColour : 'text-soft'}
      />
    </div>
  )
}

export function KoSplit({ legend }: { legend: LegendStats }) {
  const parts = [
    { name: legend.weapons[0], share: legend.koShare.weapons[0], fill: 'bg-primary/80' },
    { name: legend.weapons[1], share: legend.koShare.weapons[1], fill: 'bg-primary/45' },
    { name: 'Unarmed', share: legend.koShare.unarmed, fill: 'bg-white/[0.14]' },
  ]

  return (
    <div className="flex gap-1">
      {parts.map((part) => (
        <div key={part.name} style={{ flexGrow: part.share, flexBasis: 0 }} className="min-w-[3.75rem]">
          <div className={`h-2 rounded-sm ${part.fill}`} />
          <div className="mt-2 flex items-center gap-1.5">
            <img src={`/images/weapons/${part.name}.svg`} alt={part.name} title={part.name} className="size-6" />
            <span className="numeric text-sm font-bold text-strong">{Math.round(part.share * 100)}%</span>
          </div>
        </div>
      ))}
    </div>
  )
}

type Column = { key: string; share: number; foot: ReactNode; isStrong: boolean }

function ShareColumns({ columns, heightRem }: { columns: Column[]; heightRem: number }) {
  const highest = Math.max(...columns.map(({ share }) => share), 0.001)

  return (
    <div className="flex items-end gap-1.5">
      {columns.map(({ key, share, foot, isStrong }) => (
        <div key={key} className="flex min-w-0 flex-1 flex-col items-center">
          <span className={`numeric text-xs font-bold ${isStrong ? 'text-strong' : 'text-soft'}`}>
            {(share * 100).toFixed(1)}
          </span>
          <span
            className={`mt-1 w-full max-w-9 rounded-t-[0.1875rem] ${isStrong ? 'bg-primary' : 'bg-primary/40'}`}
            style={{ height: `${Math.max(0.125, (share / highest) * heightRem)}rem` }}
          />
          <span className="mt-2 flex h-6 items-center justify-center text-xs whitespace-nowrap text-soft">{foot}</span>
        </div>
      ))}
    </div>
  )
}

export function BestPlayers({ legend, count = 4 }: { legend: LegendStats; count?: number }) {
  return (
    <ol>
      {legend.bestPlayers.slice(0, count).map((player) => (
        <li key={player.brawlhallaId} className="flex h-9 items-center gap-3">
          {regionOption(player.region)?.flag}
          <Link
            to="/player/$id"
            params={{ id: String(player.brawlhallaId) }}
            className="min-w-0 flex-1 truncate font-semibold text-strong hover:text-primary"
          >
            {player.name}
          </Link>
          <span className="numeric text-sm text-soft">
            {player.wins}W {player.games - player.wins}L
          </span>
          <span className="numeric w-12 text-right font-bold text-strong">{player.rating.toLocaleString('en-GB')}</span>
        </li>
      ))}
    </ol>
  )
}

function AlsoPlayed({ legend, onSelect }: { legend: LegendStats; onSelect: (key: string) => void }) {
  const pairs = legend.pairs.filter(({ players }) => players >= fewestSharedPlayers)

  if (pairs.length === 0) {
    return null
  }

  return (
    <Block label="Their players also pick">
      <div className="flex gap-4">
        {pairs.map((pair) => (
          <button
            key={pair.key}
            type="button"
            onClick={() => onSelect(pair.key)}
            className="flex items-center gap-2 text-left"
          >
            <img src={legendAvatarUrl(pair.key)} alt="" className="size-9 rounded-md bg-raised object-cover" />
            <span className="text-sm leading-tight font-semibold text-text">{legendByKey.get(pair.key)?.name}</span>
          </button>
        ))}
      </div>
    </Block>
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
  const columns = statsRegions.map((region) => ({
    key: region,
    share: legend.regionShare[region],
    foot: regionOption(region)?.flag,
    isStrong: isRegionFavourite(legend, region),
  }))

  return <ShareColumns columns={columns} heightRem={3.5} />
}

export function LegendDetail({ legend, onSelect }: { legend: LegendStats; onSelect: (key: string) => void }) {
  const highestBand = Math.max(...legend.eloShare)

  const eloColumns = eloBandLabels.map((label, band) => ({
    key: label,
    share: legend.eloShare[band] ?? 0,
    foot: label
      .replace('Below 2000', '<2k')
      .replace('000+', 'k+')
      .replace('00+', '+')
      .replace(/^(\d)(\d)\+$/, '$1.$2k+'),
    isStrong: legend.eloShare[band] === highestBand,
  }))

  return (
    <div className="space-y-6">
      <Block label="How it gets KOs">
        <KoSplit legend={legend} />
      </Block>
      <div className="grid grid-cols-[minmax(0,9fr)_minmax(0,5fr)] gap-8">
        <Block label="Pick rate by region">
          <RegionColumns legend={legend} />
        </Block>
        <Block label="By Elo">
          <ShareColumns columns={eloColumns} heightRem={3.5} />
        </Block>
      </div>
      <Block label="Best rated">
        <BestPlayers legend={legend} />
      </Block>
      <AlsoPlayed legend={legend} onSelect={onSelect} />
    </div>
  )
}

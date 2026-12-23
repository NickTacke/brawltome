import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { changeColour, formatChange } from '../queue/queue-format'
import { LargeRegionFlag, regionOption } from '../regions'
import { nameLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel, seasonChange } from './account-model'
import { listRowStyle } from './account-styles'
import { besideChartHiddenStyle } from './pin-columns'

function Standing({ row }: { row: PinnedPlayerRow }) {
  const change = seasonChange(row)

  if (row.rating === null || row.games === 0) {
    return <span className="text-right text-sm text-soft sm:col-span-2 xl:col-span-1 2xl:col-span-2">Unranked</span>
  }

  return (
    <>
      <span
        className={`text-right numeric text-sm font-semibold ${changeColour(change ?? 0)} ${besideChartHiddenStyle}`}
      >
        {change ? formatChange(change) : ''}
      </span>
      <span className="text-right numeric whitespace-nowrap">
        <span className="text-lg font-bold text-strong">{row.rating}</span>
        <span className={`text-sm text-soft ${besideChartHiddenStyle}`}>
          <span className="mx-1.5 text-soft/40">/</span>
          {row.peakRating ?? row.rating}
        </span>
      </span>
    </>
  )
}

type PlayerRowProps = {
  row: PinnedPlayerRow
  columnsStyle: string
  isLifted: boolean
  onHighlight: (brawlhallaId: number | null) => void
  // true while a small screen shows the row's buttons in place of its numbers
  isEditing?: boolean
  children: ReactNode
}

// one player of the list beside the chart, with its buttons as children
export function PlayerRow({ row, columnsStyle, isLifted, onHighlight, isEditing = false, children }: PlayerRowProps) {
  const region = regionOption(row.region)?.value ?? 'all'

  return (
    <li
      onMouseEnter={() => onHighlight(row.brawlhallaId)}
      onMouseLeave={() => onHighlight(null)}
      className={`group relative hover:bg-white/[0.05] ${listRowStyle} ${isLifted ? 'bg-white/[0.05]!' : ''} ${isEditing ? 'max-xl:flex max-xl:items-center' : ''} ${columnsStyle}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex w-8 shrink-0">{region !== 'all' && <LargeRegionFlag region={region} />}</span>
        <img
          src={legendAvatarUrl(row.legendNameKey)}
          alt=""
          className="size-9 shrink-0 rounded-md bg-raised object-cover object-top"
        />
        <div className="min-w-0 flex-1 pl-1">
          <PlayerLink playerId={row.brawlhallaId} className={nameLinkStyle}>
            {playerLabel(row)}
          </PlayerLink>
        </div>
      </div>
      {children}
      <div className={isEditing ? 'max-xl:hidden xl:contents' : 'contents'}>
        <Standing row={row} />
      </div>
    </li>
  )
}

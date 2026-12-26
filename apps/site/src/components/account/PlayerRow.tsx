import type { ReactNode } from 'react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { legendName, rankBanner, tierName } from '../player/player-format'
import { changeColour, formatChange } from '../queue/queue-format'
import { LargeRegionFlag, regionOption } from '../regions'
import { nameLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel, seasonChange } from './account-model'
import { listRowStyle } from './account-styles'
import type { LineStyle } from './line-styles'
import { faceOutline } from './line-styles'
import { besideChartHiddenStyle, pinColumnsStyle } from './pin-columns'

const shownLegends = 3

function Legends({ row }: { row: PinnedPlayerRow }) {
  return (
    <span className={`flex gap-1.5 ${besideChartHiddenStyle}`}>
      {row.topLegends.slice(0, shownLegends).map(({ key, games }) => (
        <img
          key={key}
          src={legendAvatarUrl(key)}
          alt=""
          title={`${legendName(key)}, ${games} games`}
          className="size-7 rounded-sm bg-raised object-cover object-top capitalize"
        />
      ))}
    </span>
  )
}

// only the elo is known yet, the other columns stay empty rather than say something untrue
function ArrivingStanding({ rating }: { rating: number | null }) {
  return (
    <span className="text-right numeric text-lg font-bold whitespace-nowrap text-strong sm:col-span-3 xl:col-span-1 2xl:col-span-3">
      {rating}
    </span>
  )
}

function Standing({ row }: { row: PinnedPlayerRow }) {
  const change = seasonChange(row)

  if (row.isArriving) {
    return <ArrivingStanding rating={row.rating} />
  }

  if (row.rating === null || row.games === 0) {
    return <span className="text-right text-sm text-soft sm:col-span-4 xl:col-span-2 2xl:col-span-4">Unranked</span>
  }

  return (
    <>
      <Legends row={row} />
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
      <img src={rankBanner(row.tier)} alt={tierName(row.tier)} className="h-8 w-6 object-contain max-sm:hidden" />
    </>
  )
}

type PlayerRowProps = {
  row: PinnedPlayerRow
  line: LineStyle
  isLifted: boolean
  onHighlight: (brawlhallaId: number | null) => void
  // true while a small screen shows the row's buttons in place of its numbers
  isEditing?: boolean
  // the row's buttons, at the end of its name
  children: ReactNode
}

// one player of the list beside the chart. the frame of the face is the colour of the player's line
export function PlayerRow({ row, line, isLifted, onHighlight, isEditing = false, children }: PlayerRowProps) {
  const region = regionOption(row.region)?.value ?? 'all'

  return (
    <li
      onMouseEnter={() => onHighlight(row.brawlhallaId)}
      onMouseLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(row.brawlhallaId)}
      onBlur={() => onHighlight(null)}
      className={`group relative hover:bg-white/[0.05] ${listRowStyle} ${isLifted ? 'bg-white/[0.05]!' : ''} ${isEditing ? 'max-xl:flex max-xl:items-center' : ''} ${pinColumnsStyle}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex w-8 shrink-0">{region !== 'all' && <LargeRegionFlag region={region} />}</span>
        <img
          src={legendAvatarUrl(row.legendNameKey, row.lastSkinId)}
          alt=""
          className="size-8 shrink-0 rounded-md bg-raised object-cover object-top"
          style={{
            outline: faceOutline(line),
            outlineOffset: '0.0625rem',
          }}
        />
        <div className="min-w-0 flex-1 pl-1">
          <PlayerLink playerId={row.brawlhallaId} className={nameLinkStyle}>
            {playerLabel(row)}
          </PlayerLink>
        </div>
        {children}
      </div>
      <div className={isEditing ? 'max-xl:hidden xl:contents' : 'contents'}>
        <Standing row={row} />
      </div>
    </li>
  )
}

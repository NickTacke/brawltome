import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { rankBanner } from '../player/player-format'
import { LargeRegionFlag, regionOption } from '../regions'
import { aboveRowLinkStyle, nameLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { iconButtonStyle, listRowStyle } from './account-styles'

export type PinActions = {
  canMoveUp: boolean
  canMoveDown: boolean
  isBusy: boolean
  onMove: (step: -1 | 1) => void
  onUnpin: () => void
}

function PinButtons({ label, actions }: { label: string; actions: PinActions }) {
  const { canMoveUp, canMoveDown, isBusy, onMove, onUnpin } = actions

  return (
    <>
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={!canMoveUp || isBusy}
        onClick={() => onMove(-1)}
        className={iconButtonStyle}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={!canMoveDown || isBusy}
        onClick={() => onMove(1)}
        className={iconButtonStyle}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Unpin ${label}`}
        disabled={isBusy}
        onClick={onUnpin}
        className={iconButtonStyle}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </>
  )
}

function PinStanding({ row }: { row: PinnedPlayerRow }) {
  if (row.rating === null || row.games === 0) {
    return <span className="text-sm text-soft">Unranked</span>
  }

  return (
    <>
      <span className="w-28 text-right numeric text-sm whitespace-nowrap text-soft max-sm:hidden">
        {row.wins}W {row.games - row.wins}L
      </span>
      <span className="text-right numeric whitespace-nowrap sm:w-28">
        <span className="text-lg font-bold text-strong">{row.rating}</span>
        <span className="text-sm text-soft max-sm:hidden">
          <span className="mx-1.5 text-soft/40">/</span>
          {row.peakRating ?? row.rating}
        </span>
      </span>
      <img src={rankBanner(row.tier)} alt="" className="h-9 w-7 shrink-0 object-contain" />
    </>
  )
}

type PinRowProps = { row: PinnedPlayerRow; isEditing: boolean; actions: PinActions }

// a touch screen has no hover, so its buttons take the place of the numbers while the list is being edited
export function PinRow({ row, isEditing, actions }: PinRowProps) {
  const region = regionOption(row.region)?.value ?? 'all'
  const buttonsStyle = isEditing ? '' : 'max-lg:hidden'
  const standingStyle = isEditing ? 'max-lg:hidden' : ''

  return (
    <li className={`group relative hover:bg-white/[0.05] ${listRowStyle}`}>
      <span className="flex w-9 shrink-0">{region !== 'all' && <LargeRegionFlag region={region} />}</span>
      <img
        src={legendAvatarUrl(row.legendNameKey)}
        alt=""
        className="-ml-1 size-9 shrink-0 rounded-md bg-raised object-cover object-top"
      />
      <div className="min-w-0 flex-1">
        <PlayerLink playerId={row.brawlhallaId} className={nameLinkStyle}>
          {playerLabel(row)}
        </PlayerLink>
      </div>
      <div
        className={`flex lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100 ${buttonsStyle} ${aboveRowLinkStyle}`}
      >
        <PinButtons label={playerLabel(row)} actions={actions} />
      </div>
      <div className={`flex shrink-0 items-center gap-4 ${standingStyle}`}>
        <PinStanding row={row} />
      </div>
    </li>
  )
}

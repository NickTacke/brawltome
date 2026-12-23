import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { GamesBar } from '../leaderboard/row/GamesBar'
import { legendName, tierColour, winPercent } from '../player/player-format'
import { LargeRegionFlag, regionOption } from '../regions'
import { aboveRowLinkStyle, nameLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { iconButtonStyle, listRowStyle } from './account-styles'
import { pinColumnsStyle, recordColumnStyle } from './pin-columns'
import { SeasonLine } from './SeasonLine'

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

const shownLegends = 5

function PinStanding({ row, fullBarGames }: { row: PinnedPlayerRow; fullBarGames: number }) {
  if (row.rating === null || row.games === 0) {
    return (
      <span className="text-right text-sm text-soft sm:col-span-3 xl:col-span-5 xl:text-left 2xl:col-span-6">
        No ranked games this season
      </span>
    )
  }

  const losses = row.games - row.wins

  return (
    <>
      <span className="flex gap-1.5 max-xl:hidden">
        {row.topLegends.slice(0, shownLegends).map(({ key, games }) => (
          <img
            key={key}
            src={legendAvatarUrl(key)}
            alt=""
            title={`${legendName(key)}, ${games} games`}
            className="size-7 rounded-sm bg-raised object-cover object-top"
          />
        ))}
      </span>
      <span className="max-xl:hidden">
        <SeasonLine ratings={row.seasonRatings} colour={tierColour(row.tier)} />
      </span>
      <span className="text-right numeric whitespace-nowrap">
        <span className="text-lg font-bold text-strong">{row.rating}</span>
        <span className="text-sm text-soft max-sm:hidden">
          <span className="mx-1.5 text-soft/40">/</span>
          {row.peakRating ?? row.rating}
        </span>
      </span>
      <span className={`text-right numeric text-sm whitespace-nowrap text-soft ${recordColumnStyle}`}>
        {row.wins}W {losses}L
      </span>
      <span className="text-right numeric text-sm text-text max-sm:hidden">
        {Math.round(winPercent(row.wins, row.games))}%
      </span>
      <span className="max-xl:hidden">
        <GamesBar entry={{ games: row.games, wins: row.wins, losses }} fullBarGames={fullBarGames} />
      </span>
    </>
  )
}

type PinRowProps = { row: PinnedPlayerRow; fullBarGames: number; isEditing: boolean; actions: PinActions }

// a small screen has no room for its buttons beside the numbers, they swap places while the list is being edited
export function PinRow({ row, fullBarGames, isEditing, actions }: PinRowProps) {
  const region = regionOption(row.region)?.value ?? 'all'

  return (
    <li
      className={`group relative hover:bg-white/[0.05] ${listRowStyle} ${isEditing ? 'max-xl:flex max-xl:items-center' : ''} ${pinColumnsStyle}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex w-9 shrink-0">{region !== 'all' && <LargeRegionFlag region={region} />}</span>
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
      <div
        className={`flex xl:opacity-0 xl:group-focus-within:opacity-100 xl:group-hover:opacity-100 ${isEditing ? '' : 'max-xl:hidden'} ${aboveRowLinkStyle}`}
      >
        <PinButtons label={playerLabel(row)} actions={actions} />
      </div>
      <div className={isEditing ? 'max-xl:hidden xl:contents' : 'contents'}>
        <PinStanding row={row} fullBarGames={fullBarGames} />
      </div>
    </li>
  )
}

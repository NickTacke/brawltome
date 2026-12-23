import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { legendAvatarUrl } from '../guild/legend-avatar-url'
import { PlayerLink } from '../guild/PlayerLink'
import { GamesBar } from '../leaderboard/row/GamesBar'
import { Rating } from '../leaderboard/row/Rating'
import { winPercent } from '../player/player-format'
import { LargeRegionFlag, regionOption } from '../regions'
import { aboveRowLinkStyle, nameLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { gamesColumnStyle, pinColumnsStyle, recordColumnStyle } from './pin-columns'

const actionStyle =
  'flex size-8 items-center justify-center rounded-sm text-soft transition-colors hover:bg-white/[0.08] hover:text-strong disabled:opacity-25 disabled:hover:bg-transparent'

export type PinActionsProps = {
  label: string
  canMoveUp: boolean
  canMoveDown: boolean
  isBusy: boolean
  onMove: (step: -1 | 1) => void
  onUnpin: () => void
}

function PinActions({ label, canMoveUp, canMoveDown, isBusy, onMove, onUnpin }: PinActionsProps) {
  return (
    <>
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={!canMoveUp || isBusy}
        onClick={() => onMove(-1)}
        className={actionStyle}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={!canMoveDown || isBusy}
        onClick={() => onMove(1)}
        className={actionStyle}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Unpin ${label}`} disabled={isBusy} onClick={onUnpin} className={actionStyle}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </>
  )
}

function PinnedName({ row }: { row: PinnedPlayerRow }) {
  const region = regionOption(row.region)?.value ?? 'all'

  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex w-9 shrink-0 max-md:hidden">{region !== 'all' && <LargeRegionFlag region={region} />}</span>
      <img
        src={legendAvatarUrl(row.legendNameKey)}
        alt=""
        className="size-10 shrink-0 rounded-md bg-raised object-cover object-top md:size-9"
      />
      <div className="min-w-0 flex-1 md:pl-1">
        <PlayerLink playerId={row.brawlhallaId} className={nameLinkStyle}>
          {playerLabel(row)}
        </PlayerLink>
        <div className="numeric text-sm leading-tight text-soft md:hidden">{row.rating ?? 'Unranked'}</div>
      </div>
    </div>
  )
}

type PinRowProps = { row: PinnedPlayerRow; fullBarGames: number; actions: Omit<PinActionsProps, 'label'> }

export function PinRow({ row, fullBarGames, actions }: PinRowProps) {
  const losses = row.games - row.wins
  const statStyle = 'text-right numeric text-sm whitespace-nowrap'

  return (
    <li
      className={`group relative h-14 rounded-md even:bg-black/[0.08] hover:bg-white/[0.05] md:h-12 ${pinColumnsStyle}`}
    >
      <PinnedName row={row} />
      {row.rating !== null && row.games > 0 ? (
        <>
          <Rating rating={row.rating} peakRating={row.peakRating} />
          <span className={`${statStyle} text-soft ${recordColumnStyle}`}>
            {row.wins}W {losses}L
          </span>
          <span className={`${statStyle} text-text max-md:hidden`}>{Math.round(winPercent(row.wins, row.games))}%</span>
          <span className={gamesColumnStyle}>
            <GamesBar entry={{ games: row.games, wins: row.wins, losses }} fullBarGames={fullBarGames} />
          </span>
        </>
      ) : (
        <span className="text-right text-sm text-soft max-md:hidden md:col-span-2 md:@min-[42rem]:col-span-3 md:@min-[56rem]:col-span-4 md:@min-[56rem]:text-left">
          No ranked games this season
        </span>
      )}
      <div
        className={`flex justify-end transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 ${aboveRowLinkStyle}`}
      >
        <PinActions label={playerLabel(row)} {...actions} />
      </div>
    </li>
  )
}

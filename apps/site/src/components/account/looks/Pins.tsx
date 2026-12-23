import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { PlayerLink } from '../../guild/PlayerLink'
import { formatGrouped, rankBanner } from '../../player/player-format'
import { regionOption } from '../../regions'
import { aboveRowLinkStyle, nameLinkStyle } from '../../table-styles'
import type { PinnedPlayerRow } from '../account-model'
import { playerLabel } from '../account-model'
import { iconButtonStyle, Portrait } from './parts'

export type PinsProps = {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

export function PinRows({ pins, isBusy, onMove, onUnpin }: PinsProps) {
  if (pins.length === 0) {
    return <div className="flex min-h-14 items-center px-4 text-soft">Nobody pinned</div>
  }

  return pins.map((pin, index) => {
    const label = playerLabel(pin)
    const move = (step: -1 | 1) => () => onMove(pin.brawlhallaId, step)

    return (
      <div
        key={pin.brawlhallaId}
        className="group relative flex h-14 items-center gap-3 px-4 transition-colors hover:bg-white/[0.04]"
      >
        <Portrait legendKey={pin.legendNameKey} className="size-9 rounded-md" />
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <PlayerLink playerId={pin.brawlhallaId} className={nameLinkStyle}>
            {label}
          </PlayerLink>
          {regionOption(pin.region)?.flag}
        </div>
        <div
          className={`flex transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 ${aboveRowLinkStyle}`}
        >
          <button
            type="button"
            aria-label={`Move ${label} up`}
            disabled={index === 0 || isBusy}
            onClick={move(-1)}
            className={iconButtonStyle}
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${label} down`}
            disabled={index === pins.length - 1 || isBusy}
            onClick={move(1)}
            className={iconButtonStyle}
          >
            <ArrowDown className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Unpin ${label}`}
            disabled={isBusy}
            onClick={() => onUnpin(pin.brawlhallaId)}
            className={iconButtonStyle}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
        <span className="w-14 text-right numeric font-semibold text-strong">
          {pin.rating === null ? '' : formatGrouped(pin.rating)}
        </span>
        <img src={rankBanner(pin.tier ?? '')} alt="" className="h-9 w-6 object-contain max-sm:hidden" />
      </div>
    )
  })
}

// the players as the faces they are in the sidebar, large enough to know them by
export function PinFaces({ pins, isBusy, onUnpin }: PinsProps) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-3 gap-y-5">
      {pins.map((pin) => {
        const label = playerLabel(pin)

        return (
          <li key={pin.brawlhallaId} className="group relative min-w-0">
            <Portrait
              legendKey={pin.legendNameKey}
              className="aspect-square w-full rounded-lg transition-[filter] group-hover:brightness-110"
            />
            <div className="mt-2 truncate">
              <PlayerLink playerId={pin.brawlhallaId} className={nameLinkStyle}>
                {label}
              </PlayerLink>
            </div>
            <div className="flex items-center gap-2 numeric text-sm text-soft">
              {regionOption(pin.region)?.flag}
              {pin.rating === null ? 'Unranked' : formatGrouped(pin.rating)}
            </div>
            <button
              type="button"
              aria-label={`Unpin ${label}`}
              disabled={isBusy}
              onClick={() => onUnpin(pin.brawlhallaId)}
              className={`absolute top-1.5 right-1.5 z-10 flex size-7 items-center justify-center rounded-md bg-ink/85 text-strong transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100`}
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { aboveRowLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { iconButtonStyle } from './account-styles'
import { PlayerRow } from './PlayerRow'
import { pinColumnsStyle } from './pin-columns'

export type PinActions = {
  canMoveUp: boolean
  canMoveDown: boolean
  isBusy: boolean
  onMove: (step: -1 | 1) => void
  onUnpin: () => void
}

const pinButtonStyle = `${iconButtonStyle} xl:size-7`

function PinButtons({ label, actions }: { label: string; actions: PinActions }) {
  const { canMoveUp, canMoveDown, isBusy, onMove, onUnpin } = actions

  return (
    <>
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={!canMoveUp || isBusy}
        onClick={() => onMove(-1)}
        className={pinButtonStyle}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={!canMoveDown || isBusy}
        onClick={() => onMove(1)}
        className={pinButtonStyle}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Unpin ${label}`}
        disabled={isBusy}
        onClick={onUnpin}
        className={pinButtonStyle}
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </>
  )
}

type PinRowProps = {
  row: PinnedPlayerRow
  isLifted: boolean
  isEditing: boolean
  actions: PinActions
  onHighlight: (brawlhallaId: number | null) => void
}

// a small screen has no room for its buttons beside the numbers, they swap places while the list is being edited
export function PinRow({ row, isLifted, isEditing, actions, onHighlight }: PinRowProps) {
  return (
    <PlayerRow
      row={row}
      columnsStyle={pinColumnsStyle}
      isLifted={isLifted}
      isEditing={isEditing}
      onHighlight={onHighlight}
    >
      <div
        className={`flex justify-end xl:opacity-0 xl:group-focus-within:opacity-100 xl:group-hover:opacity-100 ${isEditing ? '' : 'max-xl:hidden'} ${aboveRowLinkStyle}`}
      >
        <PinButtons label={playerLabel(row)} actions={actions} />
      </div>
    </PlayerRow>
  )
}

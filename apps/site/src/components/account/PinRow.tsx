import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { aboveRowLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { iconButtonStyle } from './account-styles'
import type { LineStyle } from './line-styles'
import { PlayerRow } from './PlayerRow'

export type PinActions = {
  canMoveUp: boolean
  canMoveDown: boolean
  onMove: (step: -1 | 1) => void
  onUnpin: () => void
}

const pinButtonStyle = `${iconButtonStyle} xl:size-7`

function PinButtons({ label, actions }: { label: string; actions: PinActions }) {
  const { canMoveUp, canMoveDown, onMove, onUnpin } = actions

  return (
    <>
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={!canMoveUp}
        onClick={() => onMove(-1)}
        className={pinButtonStyle}
      >
        <ArrowUp className="size-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={!canMoveDown}
        onClick={() => onMove(1)}
        className={pinButtonStyle}
      >
        <ArrowDown className="size-4" aria-hidden="true" />
      </button>
      <button type="button" aria-label={`Unpin ${label}`} onClick={onUnpin} className={pinButtonStyle}>
        <X className="size-4" aria-hidden="true" />
      </button>
    </>
  )
}

type PinRowProps = {
  row: PinnedPlayerRow
  line: LineStyle
  isLifted: boolean
  isEditing: boolean
  actions: PinActions
  onHighlight: (brawlhallaId: number | null) => void
}

// a small screen has no room for its buttons beside the numbers, they swap places while the list is being edited
export function PinRow({ row, line, isLifted, isEditing, actions, onHighlight }: PinRowProps) {
  return (
    <PlayerRow row={row} line={line} isLifted={isLifted} isEditing={isEditing} onHighlight={onHighlight}>
      <div
        className={`flex xl:pointer-fine:opacity-0 xl:pointer-fine:group-focus-within:opacity-100 xl:pointer-fine:group-hover:opacity-100 ${isEditing ? '' : 'max-xl:hidden'} ${aboveRowLinkStyle}`}
      >
        <PinButtons label={playerLabel(row)} actions={actions} />
      </div>
    </PlayerRow>
  )
}

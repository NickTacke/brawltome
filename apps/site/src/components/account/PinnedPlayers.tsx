import type { ReactNode } from 'react'
import { useState } from 'react'
import { columnLabel } from '../player/player-styles'
import type { PinnedPlayerRow } from './account-model'
import { listStyle, quietButtonStyle } from './account-styles'
import type { LineStyle } from './line-styles'
import { PinRow } from './PinRow'
import { besideChartHiddenStyle, pinColumnsStyle } from './pin-columns'

type Listed = {
  lineOf: (brawlhallaId: number) => LineStyle
  highlightedId: number | null
  onHighlight: (brawlhallaId: number | null) => void
}

// without pins there is nothing under the column names, so they stay away
function ListHead({ hasRows }: { hasRows: boolean }) {
  return (
    <div className={`h-10 border-y border-line/40 px-3 ${pinColumnsStyle}`}>
      <h2 className={columnLabel}>Pinned players</h2>
      {hasRows && <ColumnNames />}
    </div>
  )
}

function ColumnNames() {
  return (
    <>
      <span aria-hidden="true" className={`${columnLabel} ${besideChartHiddenStyle}`}>
        Legends
      </span>
      <span aria-hidden="true" className={`${columnLabel} text-right! ${besideChartHiddenStyle}`}>
        Season
      </span>
      <span aria-hidden="true" className={`${columnLabel} text-right! max-sm:hidden`}>
        <span className={besideChartHiddenStyle}>Current / Peak</span>
        <span className="hidden xl:max-2xl:inline">Elo</span>
      </span>
    </>
  )
}

type PinnedPlayersProps = Listed & {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
  // the way to pin another player, under the last row
  children: ReactNode
}

export function PinnedPlayers({
  pins,
  isBusy,
  onMove,
  onUnpin,
  lineOf,
  highlightedId,
  onHighlight,
  children,
}: PinnedPlayersProps) {
  const [isEditing, setIsEditing] = useState(false)

  return (
    <section className={listStyle}>
      <ListHead hasRows={pins.length > 0} />
      <ul>
        {pins.map((row, index) => (
          <PinRow
            key={row.brawlhallaId}
            row={row}
            line={lineOf(row.brawlhallaId)}
            isLifted={row.brawlhallaId === highlightedId}
            isEditing={isEditing}
            onHighlight={onHighlight}
            actions={{
              canMoveUp: index > 0,
              canMoveDown: index < pins.length - 1,
              isBusy,
              onMove: (step) => onMove(row.brawlhallaId, step),
              onUnpin: () => onUnpin(row.brawlhallaId),
            }}
          />
        ))}
      </ul>
      {pins.length > 0 && (
        <button
          type="button"
          aria-pressed={isEditing}
          onClick={() => setIsEditing(!isEditing)}
          className={`mt-1 ml-1 xl:hidden ${quietButtonStyle}`}
        >
          {isEditing ? 'Done' : 'Reorder or unpin'}
        </button>
      )}
      <div className="mx-3 mt-3">{children}</div>
    </section>
  )
}

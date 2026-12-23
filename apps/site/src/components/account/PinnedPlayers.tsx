import { useState } from 'react'
import { columnLabel } from '../player/player-styles'
import { aboveRowLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { listStyle, quietButtonStyle, rowButtonStyle } from './account-styles'
import type { LineStyle } from './line-styles'
import { PinRow } from './PinRow'
import { PlayerRow } from './PlayerRow'
import { besideChartHiddenStyle, pinColumnsStyle } from './pin-columns'

type Listed = {
  lineOf: (brawlhallaId: number) => LineStyle
  highlightedId: number | null
  onHighlight: (brawlhallaId: number | null) => void
}

function ListHead({ title }: { title: string }) {
  return (
    <div className={`h-10 border-y border-line/40 px-3 ${pinColumnsStyle}`}>
      <h2 className={columnLabel}>{title}</h2>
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
      <span className="max-sm:hidden" />
    </div>
  )
}

type PinnedPlayersProps = Listed & {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

export function PinnedPlayers({
  pins,
  isBusy,
  onMove,
  onUnpin,
  lineOf,
  highlightedId,
  onHighlight,
}: PinnedPlayersProps) {
  const [isEditing, setIsEditing] = useState(false)

  return (
    <section className={listStyle}>
      <ListHead title="Pinned players" />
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
      <button
        type="button"
        aria-pressed={isEditing}
        onClick={() => setIsEditing(!isEditing)}
        className={`mt-1 ml-1 xl:hidden ${quietButtonStyle}`}
      >
        {isEditing ? 'Done' : 'Reorder or unpin'}
      </button>
    </section>
  )
}

type SuggestedPlayersProps = Listed & {
  suggestions: PinnedPlayerRow[]
  isBusy: boolean
  onPin: (brawlhallaId: number) => void
}

// the top of the ladder, for an account that follows nobody yet
export function SuggestedPlayers({
  suggestions,
  isBusy,
  onPin,
  lineOf,
  highlightedId,
  onHighlight,
}: SuggestedPlayersProps) {
  return (
    <section className={listStyle}>
      <ListHead title="Top players" />
      <ul>
        {suggestions.map((row) => (
          <PlayerRow
            key={row.brawlhallaId}
            row={row}
            line={lineOf(row.brawlhallaId)}
            isLifted={row.brawlhallaId === highlightedId}
            onHighlight={onHighlight}
          >
            <button
              type="button"
              aria-label={`Pin ${playerLabel(row)}`}
              disabled={isBusy}
              onClick={() => onPin(row.brawlhallaId)}
              className={`${rowButtonStyle} ${aboveRowLinkStyle}`}
            >
              Pin
            </button>
          </PlayerRow>
        ))}
      </ul>
    </section>
  )
}

import { useState } from 'react'
import { columnLabel } from '../player/player-styles'
import { aboveRowLinkStyle } from '../table-styles'
import type { PinnedPlayerRow } from './account-model'
import { playerLabel } from './account-model'
import { listStyle, quietButtonStyle, rowButtonStyle } from './account-styles'
import { PinRow } from './PinRow'
import { PlayerRow } from './PlayerRow'
import { pinColumnsStyle, suggestionColumnsStyle } from './pin-columns'

type Highlight = { highlightedId: number | null; onHighlight: (brawlhallaId: number | null) => void }

type ListHeadProps = { title: string; columnsStyle: string; hasButtonColumn?: boolean }

function ListHead({ title, columnsStyle, hasButtonColumn = false }: ListHeadProps) {
  return (
    <div className={`h-10 border-y border-line/40 px-3 ${columnsStyle}`}>
      <h2 className={columnLabel}>{title}</h2>
      <span className="max-xl:hidden" />
      <span aria-hidden="true" className={`${columnLabel} text-right! max-2xl:hidden`}>
        Season
      </span>
      <span aria-hidden="true" className={`${columnLabel} text-right! max-xl:hidden`}>
        <span className="max-2xl:hidden">Current / Peak</span>
        <span className="2xl:hidden">Elo</span>
      </span>
      {hasButtonColumn && <span className="xl:hidden" />}
    </div>
  )
}

type PinnedPlayersProps = Highlight & {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

export function PinnedPlayers({ pins, isBusy, onMove, onUnpin, highlightedId, onHighlight }: PinnedPlayersProps) {
  const [isEditing, setIsEditing] = useState(false)

  return (
    <section className={`relative ${listStyle}`}>
      <ListHead title="Pinned players" columnsStyle={pinColumnsStyle} />
      <button
        type="button"
        aria-pressed={isEditing}
        onClick={() => setIsEditing(!isEditing)}
        className={`absolute top-1 right-1 bg-ink xl:hidden ${quietButtonStyle}`}
      >
        {isEditing ? 'Done' : 'Edit'}
      </button>
      <ul>
        {pins.map((row, index) => (
          <PinRow
            key={row.brawlhallaId}
            row={row}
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
    </section>
  )
}

type SuggestedPlayersProps = Highlight & {
  suggestions: PinnedPlayerRow[]
  isBusy: boolean
  onPin: (brawlhallaId: number) => void
}

// the top of the ladder, for an account that follows nobody yet
export function SuggestedPlayers({ suggestions, isBusy, onPin, highlightedId, onHighlight }: SuggestedPlayersProps) {
  return (
    <section className={listStyle}>
      <ListHead title="Top players" columnsStyle={suggestionColumnsStyle} hasButtonColumn />
      <ul>
        {suggestions.map((row) => (
          <PlayerRow
            key={row.brawlhallaId}
            row={row}
            columnsStyle={suggestionColumnsStyle}
            isLifted={row.brawlhallaId === highlightedId}
            onHighlight={onHighlight}
          >
            <div className={`flex justify-end max-xl:order-last ${aboveRowLinkStyle}`}>
              <button
                type="button"
                aria-label={`Pin ${playerLabel(row)}`}
                disabled={isBusy}
                onClick={() => onPin(row.brawlhallaId)}
                className={rowButtonStyle}
              >
                Pin
              </button>
            </div>
          </PlayerRow>
        ))}
      </ul>
    </section>
  )
}

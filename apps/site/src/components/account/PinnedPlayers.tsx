import { useState } from 'react'
import { columnLabel } from '../player/player-styles'
import type { PinnedPlayerRow } from './account-model'
import { listStyle, quietButtonStyle, sectionTitleStyle } from './account-styles'
import { PinRow } from './PinRow'
import { pinColumnsStyle, recordColumnStyle } from './pin-columns'

type PinnedPlayersProps = {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

function PinsHead() {
  return (
    <div aria-hidden="true" className={`mt-3 h-10 border-y border-line/40 px-3 max-xl:hidden ${pinColumnsStyle}`}>
      <span className={columnLabel}>Player</span>
      <span />
      <span className={columnLabel}>Legends</span>
      <span className={columnLabel}>This season</span>
      <span className={`${columnLabel} text-right!`}>Current / Peak</span>
      <span className={`${columnLabel} text-right! ${recordColumnStyle}`}>Record</span>
      <span className={`${columnLabel} text-right!`}>Win rate</span>
      <span className={columnLabel}>Games</span>
    </div>
  )
}

export function PinnedPlayers({ pins, isBusy, onMove, onUnpin }: PinnedPlayersProps) {
  const [isEditing, setIsEditing] = useState(false)
  const fullBarGames = Math.max(0, ...pins.map((row) => row.games))

  return (
    <section>
      <div className="flex items-center justify-between">
        <h2 className={sectionTitleStyle}>Pinned players</h2>
        {pins.length > 0 && (
          <button
            type="button"
            aria-pressed={isEditing}
            onClick={() => setIsEditing(!isEditing)}
            className={`-mr-2 xl:hidden ${quietButtonStyle}`}
          >
            {isEditing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>
      {pins.length === 0 ? (
        <p className="mt-2 text-soft">None yet</p>
      ) : (
        <div className={listStyle}>
          <PinsHead />
          <ul className="max-xl:mt-2">
            {pins.map((row, index) => (
              <PinRow
                key={row.brawlhallaId}
                row={row}
                fullBarGames={fullBarGames}
                isEditing={isEditing}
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
        </div>
      )}
    </section>
  )
}

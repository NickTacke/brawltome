import { useState } from 'react'
import type { PinnedPlayerRow } from './account-model'
import { listStyle, quietButtonStyle, sectionStyle, sectionTitleStyle } from './account-styles'
import { PinRow } from './PinRow'

type PinnedPlayersProps = {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

export function PinnedPlayers({ pins, isBusy, onMove, onUnpin }: PinnedPlayersProps) {
  const [isEditing, setIsEditing] = useState(false)

  return (
    <section className={sectionStyle}>
      <div className="flex items-center justify-between lg:block">
        <h2 className={sectionTitleStyle}>Pinned players</h2>
        {pins.length > 0 && (
          <button
            type="button"
            aria-pressed={isEditing}
            onClick={() => setIsEditing(!isEditing)}
            className={`-mr-2 lg:hidden ${quietButtonStyle}`}
          >
            {isEditing ? 'Done' : 'Edit'}
          </button>
        )}
      </div>
      {pins.length === 0 ? (
        <p className="text-soft lg:leading-12">None yet</p>
      ) : (
        <ul className={listStyle}>
          {pins.map((row, index) => (
            <PinRow
              key={row.brawlhallaId}
              row={row}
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
      )}
    </section>
  )
}

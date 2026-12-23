import { columnLabel, sectionTitle } from '../player/player-styles'
import type { PinnedPlayerRow } from './account-model'
import { PinRow } from './PinRow'
import { gamesColumnStyle, pinColumnsStyle, recordColumnStyle } from './pin-columns'

type PinnedPlayersProps = {
  pins: PinnedPlayerRow[]
  isBusy: boolean
  hasFailed: boolean
  onMove: (brawlhallaId: number, step: -1 | 1) => void
  onUnpin: (brawlhallaId: number) => void
}

function PinsHead() {
  return (
    <div aria-hidden="true" className={`h-10 border-y border-line/40 max-md:hidden ${pinColumnsStyle}`}>
      <span className={columnLabel}>Player</span>
      <span className={`${columnLabel} text-right!`}>
        {/* a tablet has no room for the peak */}
        <span className="max-lg:hidden">Current / Peak</span>
        <span className="lg:hidden">Elo</span>
      </span>
      <span className={`${columnLabel} text-right! ${recordColumnStyle}`}>Record</span>
      <span className={`${columnLabel} text-right!`}>Win rate</span>
      <span className={`${columnLabel} ${gamesColumnStyle}`}>Games</span>
    </div>
  )
}

export function PinnedPlayers({ pins, isBusy, hasFailed, onMove, onUnpin }: PinnedPlayersProps) {
  const fullBarGames = Math.max(0, ...pins.map((row) => row.games))

  return (
    <section>
      <h2 className={sectionTitle}>Pinned players</h2>
      {hasFailed && (
        <p role="alert" className="mt-1 text-sm font-medium text-red-400">
          Couldn't save that change. Please try again.
        </p>
      )}
      {pins.length === 0 ? (
        <p className="mt-1 text-soft">Nobody yet. Open a player and press Pin to keep them here and in the sidebar.</p>
      ) : (
        <div className="@container -mx-3 mt-3">
          <PinsHead />
          <ul>
            {pins.map((row, index) => (
              <PinRow
                key={row.brawlhallaId}
                row={row}
                fullBarGames={fullBarGames}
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

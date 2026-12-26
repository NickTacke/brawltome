import type { Match } from '@brawltome/match-drawing'
import { heldButtonsAt } from '../held-buttons'

function PlayerInputs({ match, slot, step }: { match: Match; slot: number; step: number }) {
  const { move, labels } = heldButtonsAt(match, slot, step)

  return (
    <div className="btv-input-player">
      <div className="btv-input-head">
        <span className="btv-input-name" style={{ color: match.colors.get(slot) }}>
          {match.names.get(slot)}
        </span>
        <span className="btv-input-move">{move}</span>
      </div>
      <div className="btv-keys">
        {labels.map((label) => (
          <span key={label} className="btv-key">
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

// the buttons each player holds and the move they're in, one column each, teammates side by side
export function InputDisplay({ match, step }: { match: Match; step: number }) {
  return (
    <div className="btv-inputs" style={{ gridTemplateColumns: `repeat(${match.teamOrder.length}, minmax(0, 1fr))` }}>
      {match.teamOrder.map((slot) => (
        <PlayerInputs key={slot} match={match} slot={slot} step={step} />
      ))}
    </div>
  )
}

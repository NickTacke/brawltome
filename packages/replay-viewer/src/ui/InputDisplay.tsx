import { playerStateAt } from '@brawltome/replay-core'
import type { Match } from '@brawltome/replay-drawing'
import { moveNotation } from '@brawltome/replay-drawing'

// the buttons in a fixed order, so held keys always read in the same order
const keys: Array<{ button: string; label: string }> = [
  { button: 'left', label: '←' },
  { button: 'up', label: '↑' },
  { button: 'down', label: '↓' },
  { button: 'right', label: '→' },
  { button: 'jump', label: 'Jump' },
  { button: 'lightAttack', label: 'Light' },
  { button: 'heavyAttack', label: 'Heavy' },
  { button: 'dodge', label: 'Dodge' },
  { button: 'throw', label: 'Throw' },
]

function PlayerInputs({ match, slot, step }: { match: Match; slot: number; step: number }) {
  const state = playerStateAt(match.timeline, slot, step)
  const held = new Set(state?.input)
  const heldKeys = keys.filter(({ button }) => held.has(button))

  return (
    <div className="btv-input-player">
      <div className="btv-input-head">
        <span className="btv-input-name" style={{ color: match.colors.get(slot) }}>
          {match.names.get(slot)}
        </span>
        <span className="btv-input-move">{moveNotation(state?.move ?? '')}</span>
      </div>
      <div className="btv-keys">
        {heldKeys.map(({ button, label }) => (
          <span key={button} className="btv-key">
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

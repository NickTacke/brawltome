import { playerStateAt } from '@brawltome/replay-core'
import type { Match } from '../match'

// the buttons in a fixed order, so a key never moves when another is pressed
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

// the game names moves like NeutralLight or AirSide; split into words for reading
export function moveLabel(move: string): string {
  return move.replaceAll(/([a-z])([A-Z])/g, '$1 $2')
}

function PlayerInputs({ match, slot, step }: { match: Match; slot: number; step: number }) {
  const state = playerStateAt(match.timeline, slot, step)
  const held = new Set(state?.input)

  return (
    <div className="btv-input-player">
      <div className="btv-input-head">
        <span className="btv-input-name" style={{ color: match.colors.get(slot) }}>
          {match.names.get(slot)}
        </span>
        <span className="btv-input-move">{moveLabel(state?.move ?? '')}</span>
      </div>
      <div className="btv-keys">
        {keys.map(({ button, label }) => (
          <span key={button} className="btv-key" data-held={held.has(button)}>
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

// the buttons each player holds and the move they're in
export function InputDisplay({ match, step }: { match: Match; step: number }) {
  if (!match.has.inputs) {
    return (
      <div className="btv-inputs">
        <div className="btv-input-player">This timeline has no inputs</div>
      </div>
    )
  }

  return (
    <div className="btv-inputs">
      {match.slots.map((slot) => (
        <PlayerInputs key={slot} match={match} slot={slot} step={step} />
      ))}
    </div>
  )
}

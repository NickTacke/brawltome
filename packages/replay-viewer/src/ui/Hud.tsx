import type { PlayerState } from '@brawltome/replay-core'
import { playerStateAt } from '@brawltome/replay-core'
import type { Match } from '../match'

function stocksLabel(stocks: number): string {
  return stocks === 1 ? '1 stock' : `${stocks} stocks`
}

function HudPlayer({ name, color, state }: { name: string; color: string; state: PlayerState }) {
  const isOut = state.status === 'eliminated'

  return (
    <div className={isOut ? 'btv-hud-player btv-hud-out' : 'btv-hud-player'}>
      <div className="btv-hud-name" style={{ color }}>
        {name}
      </div>
      <div className="btv-hud-damage">{Math.round(state.damage)}</div>
      <div className="btv-hud-stocks">{stocksLabel(state.stocks)}</div>
    </div>
  )
}

// each player's damage and stocks left
export function Hud({ match, step }: { match: Match; step: number }) {
  return (
    <div className="btv-hud">
      {match.slots.map((slot) => {
        const state = playerStateAt(match.timeline, slot, step)

        if (!state) {
          return null
        }

        const name = match.names.get(slot) ?? `P${slot}`
        const color = match.colors.get(slot) ?? 'inherit'

        return <HudPlayer key={slot} name={name} color={color} state={state} />
      })}
    </div>
  )
}

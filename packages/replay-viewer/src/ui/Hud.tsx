import type { Match, Overlays } from '@brawltome/match-drawing'
import { shortNameOf } from '@brawltome/match-drawing'
import { damageColor, damageNumberColor } from '../damage-color'
import type { HudPlayer, StockLoss } from '../hud'
import { bannerAt, hudRowsAt } from '../hud'
import type { Knockout } from '../knockouts'
import { KnockoutLine } from './KnockoutLine'
import { Portrait } from './Portrait'

// the lower right of the ring, thick, in the colour of the damage
const arc = 'M 95 52 A 45 45 0 0 1 40 94'

function DamageArc({ color }: { color: string }) {
  return (
    <svg className="btv-hud-arc" viewBox="0 0 100 100">
      <path d={arc} className="btv-hud-arc-edge" />
      <path d={arc} stroke={color} className="btv-hud-arc-fill" />
    </svg>
  )
}

function LostStock({ landed, alpha }: StockLoss) {
  // from under the portrait and upright to its middle and tilted
  const style = { opacity: alpha, transform: `translateY(${(1 - landed) * 45}%) rotate(${landed * -14}deg)` }

  return (
    <span className="btv-hud-loss" style={style}>
      -1
    </span>
  )
}

function PlayerHud({ player }: { player: HudPlayer }) {
  const { name, stocks, points } = player
  // the game cuts the decimals off
  const damage = Math.floor(player.damage)
  const numberColor = damageNumberColor(player.damage)

  return (
    <li className="btv-hud-player">
      <span className="btv-said">
        {`${name}: ${damage} damage`}
        {stocks === undefined ? '' : `, stocks left: ${stocks}`}
        {points === undefined ? '' : `, points: ${points}`}
      </span>
      <span className="btv-hud-name" aria-hidden="true">
        {shortNameOf(name)}
      </span>
      <span className="btv-hud-face" aria-hidden="true">
        <Portrait color={player.color} pictures={player.pictures} />
        <DamageArc color={damageColor(player.damage)} />
        <span className="btv-hud-stocks">{stocks ?? points}</span>
        <span className="btv-hud-damage" style={{ color: numberColor }}>
          {damage}
        </span>
        {player.loss ? <LostStock {...player.loss} /> : null}
      </span>
    </li>
  )
}

type HudProps = { match: Match; knockouts: Knockout[]; step: number }

// the players in the stage's top right corner, as the game stands them
export function Corner({ match, knockouts, step }: HudProps) {
  return (
    <div
      className="btv-hud-rows"
      data-points={match.scores.size > 0}
      role="group"
      aria-label={match.scores.size > 0 ? 'Damage and points' : 'Damage and stocks'}
    >
      {hudRowsAt(match, knockouts, step).map((players) => (
        <ul key={players.map((player) => player.slot).join()} className="btv-hud-players">
          {players.map((player) => (
            <PlayerHud key={player.slot} player={player} />
          ))}
        </ul>
      ))}
    </div>
  )
}

// what lies over the canvas's top edge: the corner and the KO line, each with its own overlay
export function Hud({ overlays, ...shown }: HudProps & { overlays: Overlays }) {
  const { match, knockouts, step } = shown
  const banner = overlays.knockouts ? bannerAt(match, knockouts, step) : undefined

  if (!banner && !overlays.hud) {
    return null
  }

  return (
    <div className="btv-hud">
      {banner ? <KnockoutLine match={match} banner={banner} /> : null}
      {overlays.hud ? <Corner {...shown} /> : null}
    </div>
  )
}

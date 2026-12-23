import type { CSSProperties } from 'react'
import { damageColor } from '../damage-color'
import type { HudPlayer, KnockoutBanner, StockLoss } from '../hud'
import { bannerAt, hudPlayersAt } from '../hud'
import type { Knockout } from '../knockouts'
import type { Match } from '../match'
import { shortNameOf } from '../short-name'

type PlayerStyle = CSSProperties & { '--btv-player': string }

const playerStyle = (color: string): PlayerStyle => ({ '--btv-player': color })

type Face = { color: string; portraitUrl: string | undefined }

// a legend's portrait in a ring of the player's colour, or the colour alone
function Portrait({ color, portraitUrl }: Face) {
  return (
    <span className="btv-hud-portrait" style={playerStyle(color)}>
      {portraitUrl ? <img src={portraitUrl} alt="" /> : null}
    </span>
  )
}

// the lower right of the ring, thick, in the colour of the damage
const arc = 'M 95 52 A 45 45 0 0 1 40 94'

function DamageArc({ color }: { color: string }) {
  return (
    <svg className="btv-hud-arc" viewBox="0 0 100 100" aria-hidden="true">
      <path d={arc} className="btv-hud-arc-edge" />
      <path d={arc} stroke={color} className="btv-hud-arc-fill" />
    </svg>
  )
}

function LostStock({ landed, alpha }: StockLoss) {
  // from under the portrait and upright to its middle and tilted
  const style = { opacity: alpha, transform: `translateY(${(1 - landed) * 45}%) rotate(${landed * -14}deg)` }

  return (
    <span className="btv-hud-loss" style={style} aria-hidden="true">
      -1
    </span>
  )
}

// the game's reds go on getting darker, too dark to read as a number
const reddestNumber = 150

function PlayerHud({ player }: { player: HudPlayer }) {
  const numberColor = damageColor(Math.min(player.damage, reddestNumber))

  return (
    <li className="btv-hud-player" style={playerStyle(player.color)} data-out={player.isOut}>
      <span className="btv-hud-name" title={player.name}>
        {shortNameOf(player.name)}
      </span>
      <span className="btv-hud-face">
        <Portrait {...player} />
        <DamageArc color={damageColor(player.damage)} />
        <span className="btv-hud-stocks">{player.stocks}</span>
        <span className="btv-hud-damage" style={{ color: numberColor }}>
          {Math.round(player.damage)}
        </span>
        {player.loss ? <LostStock {...player.loss} /> : null}
      </span>
    </li>
  )
}

function KnockoutLine({ match, banner }: { match: Match; banner: KnockoutBanner }) {
  const faceOf = (slot: number): Face => ({
    color: match.colors.get(slot) ?? '#888888',
    portraitUrl: match.portraits.get(slot),
  })

  return (
    <div className="btv-ko">
      <Portrait {...faceOf(banner.killer)} />
      <span className="btv-ko-name">{match.names.get(banner.killer)}</span>
      <span className="btv-ko-arrow" aria-hidden="true" />
      <Portrait {...faceOf(banner.victim)} />
    </div>
  )
}

type HudProps = { match: Match; knockouts: Knockout[]; step: number }

// the players in the stage's top right corner, as the game stands them, and the KO over its middle
export function Hud({ match, knockouts, step }: HudProps) {
  const banner = bannerAt(match, knockouts, step)

  return (
    <div className="btv-hud">
      {banner ? <KnockoutLine key={banner.step} match={match} banner={banner} /> : null}
      <ul className="btv-hud-players" aria-label="Damage and stocks">
        {hudPlayersAt(match, knockouts, step).map((player) => (
          <PlayerHud key={player.slot} player={player} />
        ))}
      </ul>
    </div>
  )
}

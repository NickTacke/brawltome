import type { PageColors } from '@brawltome/match-drawing'
import { matchColors } from '@brawltome/match-drawing'
import type { CSSProperties } from 'react'
import type { ReplayMatchInput, ReplayPlayerInput } from '../source/replay-answer'
import { tilePictureOf } from '../source/replay-answer'
import { formatDuration } from './format'

function kindOf(match: ReplayMatchInput): string | null {
  if (!match.isRanked) {
    return null
  }

  return match.hasTeams ? 'Ranked 2v2' : 'Ranked 1v1'
}

function bySlot(left: ReplayPlayerInput, right: ReplayPlayerInput): number {
  return left.slot - right.slot
}

function sidesOf(players: ReplayPlayerInput[]): ReplayPlayerInput[][] {
  const sides = [...new Set(players.map((player) => player.side))].sort((left, right) => left - right)

  return sides.map((side) => players.filter((player) => player.side === side).sort(bySlot))
}

type PlayerStyle = CSSProperties & { '--btv-player': string }

// one player as the match will show them before their art is drawn: the legend's portrait in a ring of their colour
function LineupPlayer({ player, color }: { player: ReplayPlayerInput; color: string | undefined }) {
  const style: PlayerStyle = { '--btv-player': color ?? 'currentColor' }
  const pictureUrl = tilePictureOf(player)

  return (
    <li className="btv-lineup-player" style={style}>
      <span className="btv-lineup-tile">
        {pictureUrl ? <img className="btv-lineup-portrait" src={pictureUrl} alt="" decoding="sync" /> : null}
      </span>
      <span className="btv-lineup-name">{player.name}</span>
      {/* the picture says which legend; without one the name has to */}
      {pictureUrl ? null : <span className="btv-lineup-legend">{player.legendDisplayName}</span>}
    </li>
  )
}

// who plays, standing on the map side by side, while the match can't be shown yet. no stocks or result, so nothing is
// given away
export function Lineup({ match, playerColors }: { match: ReplayMatchInput; playerColors?: PageColors }) {
  const colors = matchColors(match.players, match.hasTeams, playerColors)
  const sides = sidesOf(match.players)
  const about = [kindOf(match), match.mapName, formatDuration(match.durationMs)].filter(Boolean).join(' · ')

  return (
    <div className="btv-lineup" data-facing={sides.length === 2}>
      <p className="btv-lineup-about">{about}</p>
      <div className="btv-lineup-sides">
        {sides.map((players) => (
          <ul key={players[0]?.slot} className="btv-lineup-side">
            {players.map((player) => (
              <LineupPlayer key={player.slot} player={player} color={colors.get(player.slot)} />
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}

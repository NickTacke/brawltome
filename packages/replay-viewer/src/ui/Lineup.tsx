import type { PageColors } from '../slot-colors'
import { matchColors } from '../slot-colors'
import type { ReplayMatchInput, ReplayPlayerInput } from '../source/replay-answer'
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

// who plays, side by side, while the match can't be shown yet. no stocks or result, so nothing is given away
export function Lineup({ match, playerColors }: { match: ReplayMatchInput; playerColors?: PageColors }) {
  const colors = matchColors(match.players, match.hasTeams, playerColors)
  const sides = sidesOf(match.players)
  const about = [kindOf(match), match.mapName, formatDuration(match.durationMs)].filter(Boolean).join(' · ')

  return (
    <div className="btv-lineup">
      <p className="btv-lineup-about">{about}</p>
      <div className="btv-lineup-sides" data-columns={sides.length === 2 ? 2 : 1}>
        {sides.map((players) => (
          <ul key={players[0]?.slot} className="btv-lineup-side">
            {players.map((player) => (
              <li key={player.slot} className="btv-lineup-player">
                {player.portraitUrl ? <img className="btv-lineup-portrait" src={player.portraitUrl} alt="" /> : null}
                <span className="btv-lineup-who">
                  <span className="btv-lineup-name" style={{ color: colors.get(player.slot) }}>
                    {player.name}
                  </span>
                  <span className="btv-lineup-legend">{player.legendDisplayName}</span>
                </span>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  )
}

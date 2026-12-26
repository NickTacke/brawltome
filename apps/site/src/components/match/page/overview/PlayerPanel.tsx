import type { SummaryPlayer } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import { legendAvatarUrl } from '../../../guild/legend-avatar-url'
import type { BoardPlayer } from './board'
import type { PanelSize } from './panel-look'
import { panelGround, panelLooks } from './panel-look'
import { StatRow } from './StatRow'
import { StockFaces } from './StockFaces'
import { WeaponBar } from './WeaponBar'
import { WinnerCrown } from './WinnerCrown'

type PlayerPanelProps = {
  player: BoardPlayer
  mostDamage: number
  size: PanelSize
  // how many are on the player's side
  teamSize: number
}

const nameLook = 'truncate font-bold text-strong'

// a player without an id has no profile to link to
function PlayerName({ player }: { player: SummaryPlayer }) {
  if (player.brawlhallaId === null) {
    return <span className={nameLook}>{player.name}</span>
  }

  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      className={`${nameLook} hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-primary`}
    >
      {player.name}
    </Link>
  )
}

// one player: their face, then who they are and the stocks they took, their damage by weapon and their numbers. on a
// phone the face is only as tall as the name, so the bar and the numbers have the panel's whole width
export function PlayerPanel({ player, mostDamage, size, teamSize }: PlayerPanelProps) {
  const { player: summary } = player.matchPlayer
  const look = panelLooks[size]

  return (
    <article
      data-panel
      aria-label={summary.name}
      className={`relative flex overflow-hidden rounded-xl ${panelGround} ${look.panel}`}
    >
      <img
        src={legendAvatarUrl(summary.legendKey, summary.skinId)}
        alt=""
        className={`flex-none rounded-lg bg-raised/70 object-cover object-top max-sm:absolute max-sm:top-2.5 max-sm:left-2.5 max-sm:size-13 sm:h-full ${look.face}`}
      />
      <div
        className={`flex min-w-0 flex-1 flex-col justify-between max-sm:gap-3.5 max-sm:px-3.5 max-sm:pb-4 ${look.body}`}
      >
        <div className="flex items-center justify-between gap-x-4 max-sm:min-h-16 max-sm:flex-col max-sm:items-start max-sm:justify-center max-sm:gap-y-1.5 max-sm:py-2 max-sm:pl-[3.9rem]">
          <p className={`flex max-w-full min-w-0 items-center gap-2 text-lg leading-tight ${look.name}`}>
            <PlayerName player={summary} />
            {player.isWinner ? <WinnerCrown /> : null}
          </p>
          <StockFaces player={player} faceSize={`size-7 ${look.stock}`} wordSize={`text-xs ${look.word}`} />
        </div>
        <WeaponBar player={player} mostDamage={mostDamage} size={size} />
        <StatRow player={player} size={size} teamSize={teamSize} />
      </div>
    </article>
  )
}

import { Link } from '@tanstack/react-router'
import { Fragment } from 'react'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { SittingPlayer } from './sittings'

// a name can be long and without a space to break at, so each is cut on its own
function PlayerName({ player }: { player: SittingPlayer }) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      preload={false}
      title={player.name}
      className="min-w-0 truncate transition-colors hover:text-primary"
    >
      {player.name}
    </Link>
  )
}

// partners share a line only from where there is room for both names
const stacked = 'gap-x-1.5 max-xl:flex-col max-xl:text-base max-xl:leading-tight'

// a player as the leaderboard shows them: the legend they play most, and their name as the way to their page
export function SittingTitle({ players }: { players: SittingPlayer[] }) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="flex shrink-0 gap-1">
        {players.map((player) => (
          <img
            key={player.slot}
            src={legendAvatarUrl(player.mostPlayedKey)}
            alt=""
            className="size-10 rounded-md bg-raised object-cover object-top"
          />
        ))}
      </span>
      <span className={`flex min-w-0 ${players.length > 1 ? stacked : ''}`}>
        {players.map((player, index) => (
          <Fragment key={player.slot}>
            {index > 0 ? <span className="text-soft max-xl:hidden">&</span> : null}
            <PlayerName player={player} />
          </Fragment>
        ))}
      </span>
    </span>
  )
}

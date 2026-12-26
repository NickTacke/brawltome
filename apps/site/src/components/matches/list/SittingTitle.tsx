import { Link } from '@tanstack/react-router'
import { Fragment } from 'react'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { ListMatch } from '../matches-model'
import { HeadNote } from './HeadNote'
import { shortAgo } from './match-row-model'
import { patchLabel, playedAtOf } from './played-at'
import type { Sitting, SittingPlayer } from './sittings'

// a name can be long and without a space to break at, so each is cut on its own
function PlayerName({ player }: { player: SittingPlayer }) {
  return (
    <Link
      to="/player/$id"
      params={{ id: String(player.brawlhallaId) }}
      className="min-w-0 truncate transition-colors hover:text-primary"
    >
      {player.name}
    </Link>
  )
}

// partners share a line only from where there is room for both names
const stacked = 'gap-x-1.5 max-xl:flex-col max-xl:text-base max-xl:leading-tight'

// by the newest match somebody knows the time of, or their patch
function whenOf(matches: ListMatch[], now: Date): string {
  // the list goes by when each was read, which can be another order
  const playedAt = matches
    .map(playedAtOf)
    .filter((at) => at !== null)
    .toSorted((left, right) => Date.parse(right) - Date.parse(left))[0]

  if (!playedAt) {
    return matches[0] ? patchLabel(matches[0]) : ''
  }

  const ago = shortAgo(playedAt, now)

  return ago === 'now' ? ago : `${ago} ago`
}

type SittingTitleProps = { sitting: Pick<Sitting, 'players' | 'matches'>; now: Date }

// a player as the leaderboard shows them: the legend they play most, and their name as the way to their page
export function SittingTitle({ sitting: { players, matches }, now }: SittingTitleProps) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <span className="flex shrink-0 gap-1">
        {players.map((player) => (
          <img
            key={player.slot}
            src={legendAvatarUrl(player.mostPlayed.legendKey, player.mostPlayed.skinId)}
            alt=""
            className="size-10 rounded-md bg-raised object-cover object-top"
          />
        ))}
      </span>
      {/* the names need their room first, so beside two long ones the note goes under them */}
      <span className="flex min-w-0 items-baseline gap-x-3 leading-tight max-xl:flex-col max-xl:items-stretch xl:flex-wrap">
        <span className={`flex min-w-0 ${players.length > 1 ? stacked : ''}`}>
          {players.map((player, index) => (
            <Fragment key={player.slot}>
              {index > 0 ? <span className="text-soft max-xl:hidden">&</span> : null}
              <PlayerName player={player} />
            </Fragment>
          ))}
        </span>
        <HeadNote>{whenOf(matches, now)}</HeadNote>
      </span>
    </span>
  )
}

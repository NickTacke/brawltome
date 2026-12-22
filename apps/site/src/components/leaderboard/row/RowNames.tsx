import { Link } from '@tanstack/react-router'
import { fixEncoding } from '../../../lib'
import type { EntryPlayer } from '../../home/entry-players'

const teamStyle = 'max-2xl:text-[0.9375rem] max-2xl:leading-[1.15rem]'

// two names share a line only where there is room for both, and there only the longer one gives way
export function RowNames({ players }: { players: EntryPlayer[] }) {
  const isTeam = players.length > 1
  const [shortest] = players.toSorted((left, right) => left.name.length - right.name.length)

  return (
    <span
      className={`flex min-w-0 text-base font-semibold text-strong max-2xl:flex-col 2xl:gap-1.5 ${isTeam ? teamStyle : ''}`}
    >
      {players.map((player, index) => (
        <span
          key={`${player.brawlhallaId}-${player.name}`}
          className={`flex min-w-0 gap-1.5 ${isTeam && player === shortest ? '2xl:max-w-1/2 2xl:shrink-0' : ''}`}
        >
          {index > 0 && <span className="text-soft max-2xl:hidden">&</span>}
          {/* a page has fifty rows, and each preloaded player page is six internal reads */}
          <Link
            to="/player/$id"
            params={{ id: String(player.brawlhallaId) }}
            preload={false}
            title={fixEncoding(player.name)}
            className="truncate transition-colors hover:text-primary"
          >
            {fixEncoding(player.name)}
          </Link>
        </span>
      ))}
    </span>
  )
}

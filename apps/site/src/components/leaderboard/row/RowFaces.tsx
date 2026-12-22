import { Link } from '@tanstack/react-router'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { EntryPlayer } from '../../home/entry-players'

export function RowFaces({ players }: { players: EntryPlayer[] }) {
  return (
    <span className="flex shrink-0 gap-1">
      {players.map(({ brawlhallaId, name, bestLegendNameKey }) => (
        // the name beside it is the same link, once is enough for a keyboard and a screen reader
        <Link
          key={`${brawlhallaId}-${name}`}
          to="/player/$id"
          params={{ id: String(brawlhallaId) }}
          preload={false}
          tabIndex={-1}
          aria-hidden="true"
          className="flex size-10 overflow-hidden rounded-md bg-raised md:size-9"
        >
          <img
            src={legendAvatarUrl(bestLegendNameKey ?? null)}
            alt=""
            loading="lazy"
            className="size-full object-cover object-top"
          />
        </Link>
      ))}
    </span>
  )
}

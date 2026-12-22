import { Link } from '@tanstack/react-router'
import { knownLegendKeys, legendAvatarUrl } from '../../guild/legend-avatar-url'
import type { EntryPlayer } from '../../home/entry-players'
import { rankBanner } from '../../player/player-format'

type FaceProps = { legendKey: string | null; tier: string | null }

function Face({ legendKey, tier }: FaceProps) {
  if (legendKey !== null && knownLegendKeys.has(legendKey)) {
    return <img src={legendAvatarUrl(legendKey)} alt="" loading="lazy" className="size-full object-cover object-top" />
  }

  // the player's rank stands in until their legends are known
  return <img src={rankBanner(tier)} alt="" loading="lazy" className="h-8 md:h-7" />
}

export function RowFaces({ players, tier }: { players: EntryPlayer[]; tier: string | null }) {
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
          className="flex size-10 items-center justify-center overflow-hidden rounded-md bg-raised md:size-9"
        >
          <Face legendKey={bestLegendNameKey ?? null} tier={tier} />
        </Link>
      ))}
    </span>
  )
}

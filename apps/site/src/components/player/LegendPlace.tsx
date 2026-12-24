import type { PlayerLegendPlacesContract } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import type { BoardRegion } from '../home/home-filters'
import { defaultRegion, parseRegion } from '../home/home-filters'
import type { LeaderboardSearch } from '../leaderboard/leaderboard-search'
import { defaultPageSize } from '../leaderboard/leaderboard-search'
import { Place } from './Placement'
import { formatGrouped } from './player-format'

export type LegendPlace = PlayerLegendPlacesContract['places'][number]

// past it a place says little, and its number would cover more of the portrait
const lastPlaceOnTile = 100

export function placeOnTile(place: LegendPlace | undefined): string | null {
  return place && place.rank.global <= lastPlaceOnTile ? `#${place.rank.global}` : null
}

export function PlaceBadge({ children }: { children: string }) {
  return (
    <span className="absolute top-0 left-0 rounded-tl-md rounded-br-md bg-ink/85 px-1 py-0.5 text-xs leading-none font-bold tracking-tight text-strong tabular-nums">
      {children}
    </span>
  )
}

const placesLine = 'flex items-baseline gap-2.5 text-[0.8125rem] whitespace-nowrap text-soft tabular-nums'

export function LegendPlaces({ place: { region, rank } }: { place: LegendPlace }) {
  return (
    <div className={placesLine}>
      <Place where={region}>{`#${formatGrouped(rank.region)}`}</Place>
      <Place where="Global">{`#${formatGrouped(rank.global)}`}</Place>
    </div>
  )
}

type BoardRow = { legend: string; region: BoardRegion; place: number; playerId: number }

// the page of the board they are on, with their row marked
function searchOfRow({ legend, region, place, playerId }: BoardRow): LeaderboardSearch {
  const page = Math.ceil(place / defaultPageSize)

  return { legend, region, page: page > 1 ? page : undefined, found: playerId }
}

const placeLink = 'underline-offset-2 hover:underline focus-visible:underline'

type LegendPlaceLinksProps = { place: LegendPlace; legendKey: string; playerId: number }

export function LegendPlaceLinks({ place: { region, rank }, legendKey, playerId }: LegendPlaceLinksProps) {
  const row = { legend: legendKey, playerId }
  const ownRegion = parseRegion(region) ?? defaultRegion

  return (
    <div className={placesLine}>
      <Link
        to="/leaderboard"
        search={searchOfRow({ ...row, region: ownRegion, place: rank.region })}
        className={placeLink}
      >
        <Place where={region}>{`#${formatGrouped(rank.region)}`}</Place>
      </Link>
      <Link
        to="/leaderboard"
        search={searchOfRow({ ...row, region: defaultRegion, place: rank.global })}
        className={placeLink}
      >
        <Place where="Global">{`#${formatGrouped(rank.global)}`}</Place>
      </Link>
    </div>
  )
}

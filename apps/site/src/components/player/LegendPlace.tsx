import type { PlayerLegendPlacesContract } from '@brawltome/contracts'
import { Link } from '@tanstack/react-router'
import type { BoardRegion } from '../home/home-filters'
import { defaultRegion, parseRegion } from '../home/home-filters'
import { rowElementId } from '../leaderboard/board-row'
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

type PlaceLinkProps = { row: BoardRow; legendTitle: string; where: string }

function PlaceLink({ row, legendTitle, where }: PlaceLinkProps) {
  const text = `#${formatGrouped(row.place)}`

  return (
    <Link
      to="/leaderboard"
      search={searchOfRow(row)}
      hash={rowElementId(row.playerId)}
      hashScrollIntoView={{ block: 'center' }}
      aria-label={`${text} ${where} on the ${legendTitle} leaderboard`}
      className="underline-offset-2 hover:underline focus-visible:underline"
    >
      <Place where={where}>{text}</Place>
    </Link>
  )
}

type LegendPlaceLinksProps = { place: LegendPlace; legendKey: string; playerId: number }

export function LegendPlaceLinks({ place, legendKey, playerId }: LegendPlaceLinksProps) {
  const { region, rank } = place
  const row = { legend: legendKey, playerId }
  const legendTitle = place.legend.name
  const regionRow = { ...row, region: parseRegion(region) ?? defaultRegion, place: rank.region }
  const globalRow = { ...row, region: defaultRegion, place: rank.global }

  return (
    <div className={placesLine}>
      <PlaceLink row={regionRow} legendTitle={legendTitle} where={region} />
      <PlaceLink row={globalRow} legendTitle={legendTitle} where="Global" />
    </div>
  )
}

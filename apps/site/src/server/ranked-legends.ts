import type { PlayerLegendPlacesContract, PlayerRankedProfileContract } from '@brawltome/contracts'
import { legendBoardRatingFloor, mainLegendKey } from '@brawltome/contracts'
import type { RankedLegend } from '../components/player/weapon-stats'

type LegendPlace = PlayerLegendPlacesContract['places'][number]

function rankedLegendOf({ legend, tier, rating, peakRating, wins, games }: LegendPlace): RankedLegend[] {
  const legendNameKey = mainLegendKey({ mainLegend: legend })

  return legendNameKey ? [{ legendId: legend.id, legendNameKey, tier, rating, peakRating, wins, games }] : []
}

// a place is often from a newer look than the profile. its own numbers have to stand beside it then, and the profile's
// can even be from last season
export function rankedLegendsWith(profile: PlayerRankedProfileContract | null, places: LegendPlace[]): RankedLegend[] {
  const known = profile?.snapshot?.rankedLegends ?? []
  const profileSeenAt = Date.parse(profile?.lastSuccessAt ?? '')
  const knownIds = new Set(known.map(({ legendId }) => legendId))

  const newer = places.filter(
    ({ legend, seenAt }) => !knownIds.has(legend.id) || !(Date.parse(seenAt) <= profileSeenAt),
  )

  const newerIds = new Set(newer.map(({ legend }) => legend.id))

  return [...known.filter(({ legendId }) => !newerIds.has(legendId)), ...newer.flatMap(rankedLegendOf)]
}

// the boards are a few minutes behind a refreshed profile. somebody it shows below where a board starts has left it
export function placesStillHeld(places: LegendPlace[], rankedLegends: RankedLegend[]): LegendPlace[] {
  const ratingById = new Map(rankedLegends.map(({ legendId, rating }) => [legendId, rating]))

  return places.filter(({ legend, rating }) => (ratingById.get(legend.id) ?? rating) >= legendBoardRatingFloor)
}

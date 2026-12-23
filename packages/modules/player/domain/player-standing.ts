import type { LadderModeContract } from '@brawltome/contracts'
import { isLadderNewer } from './ranked-observation'

// the numbers one source gave for a player or a team, and when we saw them
export type SeenStanding = {
  region: string
  rating: number
  peakRating: number
  tier: string | null
  wins: number
  games: number
  seenAt: Date
}

export type SeasonStanding = SeenStanding & { season: number }

export type SeasonOf = (seenAt: Date) => number

// a ladder as one player sees it; the partner is set for a 2v2 team only
export type PlayerLadder = { mode: LadderModeContract; partnerId: number | null }

// V0 also answers for modes they haven't played, with zeros
function isPlayed({ rating, games }: SeenStanding): boolean {
  return rating > 0 && games > 0
}

// V0 stops at Diamond, so whether somebody is Valhallan is for the ladder or an official board to say
export function officialTier<Tier extends string | null>(tier: Tier, isListedValhallan: boolean): Tier | 'Valhallan' {
  return isListedValhallan && tier?.startsWith('Diamond') ? 'Valhallan' : tier
}

export function refreshedTier(refreshTier: string | null, ladderTier: string | null): string | null {
  return officialTier(refreshTier, ladderTier?.startsWith('Valhallan') ?? false)
}

function isNewerOnLadder(ladder: SeenStanding, refresh: SeenStanding): boolean {
  return isLadderNewer({ games: refresh.games, at: refresh.seenAt }, { games: ladder.games, at: ladder.seenAt })
}

// the newest numbers of one mode or team, from the ladder and their last profile refresh
export function newestStanding(
  ladder: SeenStanding | null,
  refresh: SeenStanding | null,
  seasonOf: SeasonOf,
): SeasonStanding | null {
  const played = refresh && isPlayed(refresh) ? refresh : null

  if (ladder && (!played || isNewerOnLadder(ladder, played))) {
    return { ...ladder, season: seasonOf(ladder.seenAt) }
  }

  if (!played) {
    return null
  }

  const season = seasonOf(played.seenAt)

  if (!ladder || seasonOf(ladder.seenAt) !== season) {
    return { ...played, season }
  }

  return {
    ...played,
    season,
    tier: refreshedTier(played.tier, ladder.tier),
    // with the same games these are the numbers the ladder already showed
    seenAt: played.games === ladder.games ? ladder.seenAt : played.seenAt,
  }
}

// the standings of the newest season among them, best rating first
export function ofNewestSeason<T extends SeasonStanding>(standings: readonly T[]): T[] {
  const newestSeason = Math.max(...standings.map(({ season }) => season))

  return standings
    .filter(({ season }) => season === newestSeason)
    .toSorted((left, right) => right.rating - left.rating || right.games - left.games)
}

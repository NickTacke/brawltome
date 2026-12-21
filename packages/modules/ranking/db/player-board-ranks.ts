import type { Sql } from '@brawltome/foundation'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { cutOffRating } from './cut-off-rating'
import { rowsByRating } from './rows-by-rating'

export type PlayerBoardRanks = { globalRank: number | null; regionRank: number | null }

type PlacedOn = {
  scope: LeaderboardScope
  rating_standing: number
  rating: number
  // the rating of the last row brawlhalla lists, on a regional board the scan filled
  cut_off_rating: number | null
}

// the global board is the regional boards merged, and each of those stops at about its region's top 1,000. so its
// first 1,000 places are complete, since no region can hold more of them than its own board lists. below that,
// players under the cut-off of a bigger region are missing, and a place is better than the player's real one
const lastExactGlobalPlace = 1_000

// picks and ranks the board as the leaderboard page does, so both show one number; a board the player is not on
// gives no row
async function readPlaces(sql: Sql, brawlhallaId: number, scopes: LeaderboardScope[]): Promise<PlacedOn[]> {
  return sql<PlacedOn[]>`
    SELECT board.scope, ranked.rating_standing, ranked.rating,
           CASE WHEN board.scope <> 'all' THEN (${cutOffRating(sql, sql`board.id`)}) END AS cut_off_rating
    FROM unnest(${scopes}::text[]) AS asked(scope)
    CROSS JOIN LATERAL (
      SELECT snapshot.id, snapshot.scope
      FROM rankings.snapshots snapshot
      JOIN rankings.generations generation
        ON generation.id = snapshot.generation_id AND generation.mode = snapshot.mode
      WHERE generation.finalized
        AND snapshot.mode = '1v1'
        AND snapshot.scope = asked.scope
      ORDER BY generation.schedule_window_at DESC, generation.id DESC
      LIMIT 1
    ) board
    CROSS JOIN LATERAL (${rowsByRating(sql, sql`board.id`)}) ranked
    WHERE ranked.player_one_id = ${brawlhallaId}
  `
}

function placeOn(places: PlacedOn[], scope: LeaderboardScope): PlacedOn | null {
  return places.find((place) => place.scope === scope) ?? null
}

// a merged row has no cut-off rating of its own, so only the place itself can be judged
function globalRankOf(place: PlacedOn | null): number | null {
  if (!place || place.rating_standing > lastExactGlobalPlace) {
    return null
  }

  return place.rating_standing
}

// a place under the cut-off says nothing
function regionRankOf(place: PlacedOn | null): number | null {
  if (!place) {
    return null
  }

  const isBelowCutOff = place.cut_off_rating !== null && place.rating < place.cut_off_rating

  return isBelowCutOff ? null : place.rating_standing
}

// null for a board they are not on, and for a place the board can't vouch for
export async function readPlayerBoardRanks(
  sql: Sql,
  input: { brawlhallaId: number; region: RegionalLeaderboardScope | null },
): Promise<PlayerBoardRanks> {
  const { brawlhallaId, region } = input
  const scopes: LeaderboardScope[] = region ? ['all', region] : ['all']
  const places = await readPlaces(sql, brawlhallaId, scopes)
  const globalPlace = placeOn(places, 'all')
  const regionPlace = region ? placeOn(places, region) : null

  return { globalRank: globalRankOf(globalPlace), regionRank: regionRankOf(regionPlace) }
}

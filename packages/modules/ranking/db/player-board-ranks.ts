import type { Sql } from '@brawltome/foundation'
import type { LeaderboardScope } from '../domain/leaderboard-publication'
import type { RegionalLeaderboardScope } from '../domain/leaderboard-source'
import { cutOffRating } from './cut-off-rating'
import { rowsByRating } from './rows-by-rating'

export type PlayerBoardRanks = { globalRank: number | null; regionRank: number | null }

// the region they play in. their row on another region's board doesn't count
export type BoardPlayer = { brawlhallaId: number; region: RegionalLeaderboardScope | null }

type PlacedOn = {
  scope: LeaderboardScope
  player_one_id: number
  rating_standing: number
  rating: number
  // the rating of the last row brawlhalla lists, on a regional board the scan filled
  cut_off_rating: number | null
}

// the global board is the regional boards merged, and each of those stops at about its region's top 1,000. so its
// first 1,000 places are complete, since no region can hold more of them than its own board lists. below that,
// players under the cut-off of a bigger region are missing, and a place is better than the player's real one
const lastExactGlobalPlace = 1_000

// picks and ranks the boards as the leaderboard page does, so both show one number; a board the player is not on
// gives no row. materialized, or postgres looks a board's cut-off up again for every player on it
async function readPlaces(sql: Sql, brawlhallaIds: number[], scopes: LeaderboardScope[]): Promise<PlacedOn[]> {
  return sql<PlacedOn[]>`
    WITH board AS MATERIALIZED (
      SELECT latest.id, latest.scope,
             CASE WHEN latest.scope <> 'all' THEN (${cutOffRating(sql, sql`latest.id`)}) END AS cut_off_rating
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
      ) latest
    )
    SELECT board.scope, ranked.player_one_id, ranked.rating_standing, ranked.rating, board.cut_off_rating
    FROM board
    CROSS JOIN LATERAL (${rowsByRating(sql, sql`board.id`)}) ranked
    WHERE ranked.player_one_id = ANY(${brawlhallaIds}::integer[])
  `
}

function placeOn(places: readonly PlacedOn[], scope: LeaderboardScope): PlacedOn | null {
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
function boardRanks(places: readonly PlacedOn[], region: RegionalLeaderboardScope | null): PlayerBoardRanks {
  const regionPlace = region ? placeOn(places, region) : null

  return { globalRank: globalRankOf(placeOn(places, 'all')), regionRank: regionRankOf(regionPlace) }
}

// by brawlhalla id, with an entry for each player asked
export async function readBoardRanks(
  sql: Sql,
  players: readonly BoardPlayer[],
): Promise<Map<number, PlayerBoardRanks>> {
  const regions = new Set(players.flatMap(({ region }) => region ?? []))
  const brawlhallaIds = players.map(({ brawlhallaId }) => brawlhallaId)
  const places = await readPlaces(sql, brawlhallaIds, ['all', ...regions])
  const placesById = Map.groupBy(places, ({ player_one_id }) => player_one_id)

  return new Map(
    players.map(({ brawlhallaId, region }) => [brawlhallaId, boardRanks(placesById.get(brawlhallaId) ?? [], region)]),
  )
}

export async function readPlayerBoardRanks(sql: Sql, player: BoardPlayer): Promise<PlayerBoardRanks> {
  const ranks = await readBoardRanks(sql, [player])

  return ranks.get(player.brawlhallaId) ?? { globalRank: null, regionRank: null }
}

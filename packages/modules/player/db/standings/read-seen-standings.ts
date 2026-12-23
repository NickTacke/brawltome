import type { LadderModeContract } from '@brawltome/contracts'
import type { Queryable } from '@brawltome/foundation'

export type SeenStandingRow = {
  brawlhalla_id: number
  mode: LadderModeContract
  // the other player of a 2v2 team
  partner_id: number | null
  region: string
  rating: number
  peak_rating: number
  tier: string | null
  wins: number
  games: number
  seen_at: Date
}

// teams are stored once, lower id first, and come back for each of their players that was asked
export function readLadderStandings(sql: Queryable, brawlhallaIds: readonly number[]) {
  const asked = sql`ANY(${[...brawlhallaIds]}::integer[])`

  return sql<SeenStandingRow[]>`
    SELECT brawlhalla_id, '1v1' AS mode, NULL::integer AS partner_id, region, rating, peak_rating, tier, wins, games,
           observed_at AS seen_at
    FROM players.leaderboard_ranked_observations
    WHERE brawlhalla_id = ${asked}
    UNION ALL
    SELECT brawlhalla_id, 'solo2v2', NULL, region, rating, peak_rating, tier, wins, games, observed_at
    FROM players.leaderboard_solo_queue_observations
    WHERE brawlhalla_id = ${asked}
    UNION ALL
    SELECT brawlhalla_id_one, '2v2', brawlhalla_id_two, region, rating, peak_rating, tier, wins, games, observed_at
    FROM players.leaderboard_team_observations
    WHERE brawlhalla_id_one = ${asked}
    UNION ALL
    SELECT brawlhalla_id_two, '2v2', brawlhalla_id_one, region, rating, peak_rating, tier, wins, games, observed_at
    FROM players.leaderboard_team_observations
    WHERE brawlhalla_id_two = ${asked}
  `
}

// what each player's own last profile refresh said
export function readRefreshedStandings(sql: Queryable, brawlhallaIds: readonly number[]) {
  return sql<SeenStandingRow[]>`
    WITH refreshed AS (
      SELECT brawlhalla_id, region, rating, peak_rating, tier, wins, games, last_success_at AS seen_at
      FROM players.ranked_profiles
      WHERE brawlhalla_id = ANY(${[...brawlhallaIds]}::integer[]) AND last_success_at IS NOT NULL
    )
    SELECT brawlhalla_id, '1v1' AS mode, NULL::integer AS partner_id, region, rating, peak_rating, tier, wins, games,
           seen_at
    FROM refreshed
    UNION ALL
    SELECT refreshed.brawlhalla_id, 'solo2v2', NULL, solo.region, solo.rating, solo.peak_rating, solo.tier, solo.wins,
           solo.games, refreshed.seen_at
    FROM refreshed
    JOIN players.ranked_solo_queue solo ON solo.brawlhalla_id = refreshed.brawlhalla_id AND solo.ordinal = 0
    UNION ALL
    SELECT refreshed.brawlhalla_id, '2v2',
           CASE WHEN team.brawlhalla_id_one = refreshed.brawlhalla_id THEN team.brawlhalla_id_two
                ELSE team.brawlhalla_id_one END,
           team.region, team.rating, team.peak_rating, team.tier, team.wins, team.games, refreshed.seen_at
    FROM refreshed
    JOIN players.ranked_fixed_teams team ON team.brawlhalla_id = refreshed.brawlhalla_id
  `
}

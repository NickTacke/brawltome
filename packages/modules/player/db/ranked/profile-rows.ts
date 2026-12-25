import { maximumRatingHistoryPoints } from '@brawltome/contracts'
import type { Queryable } from '@brawltome/foundation'

type ProfileSnapshotRow = {
  region: string
  rating: number
  peak_rating: number
  tier: string
  wins: number
  games: number
}

type ProfileStateRow = {
  brawlhalla_id: number
  checked_at: Date
  global_rank: number | null
  region_rank: number | null
  ranked_main_legend_id: number | null
  ranked_main_legend_name_key: string | null
  observation_region: string | null
  observation_rating: number | null
  observation_peak_rating: number | null
  observation_tier: string | null
  observation_wins: number | null
  observation_games: number | null
  observation_observed_at: Date | null
}

export type RefreshedProfileRow = ProfileStateRow & { last_success_at: Date } & ProfileSnapshotRow

// the table's check keeps the snapshot columns null until the first successful refresh, and all of them set after
type ProfileRow =
  | (ProfileStateRow & { last_success_at: null } & { [Column in keyof ProfileSnapshotRow]: null })
  | RefreshedProfileRow

export type ValuesRow = {
  rating: number
  peak_rating: number
  tier: string
  wins: number
  games: number
}

export type HistoryRow = Omit<ValuesRow, 'tier'> & {
  tier: string | null
  recorded_at: Date
  history_source: 'v0-player-snapshot' | 'v2-legacy' | 'ladder'
  // what the ladder last showed when a refresh gave this point
  ladder_games: number | null
  ladder_tier: string | null
  ladder_observed_at: Date | null
}

export type ObservationValuesRow = {
  observation_rating: number | null
  observation_peak_rating: number | null
  observation_tier: string | null
  observation_wins: number | null
  observation_games: number | null
  observation_observed_at: Date | null
}

export type LegendRow = ValuesRow & {
  legend_id: number
  legend_name_key: string
}

export type FixedTeamRow = ValuesRow &
  ObservationValuesRow & {
    brawlhalla_id_one: number
    brawlhalla_id_two: number
    team_name: string
    region: string
    global_rank: number | null
  }

export type SoloQueueRow = ValuesRow &
  ObservationValuesRow & {
    second_player_id: 0
    team_name: string
    region: string
    global_rank: number | null
  }

export async function readProfileRow(sql: Queryable, brawlhallaId: number): Promise<ProfileRow | undefined> {
  const [profile] = await sql<ProfileRow[]>`
    SELECT profile.brawlhalla_id, profile.checked_at, profile.last_success_at, profile.region,
           profile.rating, profile.peak_rating, profile.tier, profile.wins, profile.games,
           profile.global_rank, profile.region_rank, profile.ranked_main_legend_id,
           profile.ranked_main_legend_name_key,
           observation.region AS observation_region, observation.rating AS observation_rating,
           observation.peak_rating AS observation_peak_rating, observation.tier AS observation_tier,
           observation.wins AS observation_wins, observation.games AS observation_games,
           observation.observed_at AS observation_observed_at
    FROM players.ranked_profiles profile
    LEFT JOIN players.leaderboard_ranked_observations observation USING (brawlhalla_id)
    WHERE profile.brawlhalla_id = ${brawlhallaId}
  `

  return profile
}

export async function readLegendRows(sql: Queryable, brawlhallaId: number): Promise<LegendRow[]> {
  return sql<LegendRow[]>`
    SELECT legend_id, legend_name_key, rating, peak_rating, tier, wins, games
    FROM players.ranked_legends
    WHERE brawlhalla_id = ${brawlhallaId}
    ORDER BY ordinal
  `
}

export async function readFixedTeamRows(sql: Queryable, brawlhallaId: number): Promise<FixedTeamRow[]> {
  return sql<FixedTeamRow[]>`
    SELECT team.brawlhalla_id_one, team.brawlhalla_id_two, team.team_name, team.rating,
           team.peak_rating, team.tier, team.wins, team.games, team.region, team.global_rank,
           observation.rating AS observation_rating, observation.peak_rating AS observation_peak_rating,
           observation.tier AS observation_tier, observation.wins AS observation_wins,
           observation.games AS observation_games, observation.observed_at AS observation_observed_at
    FROM players.ranked_fixed_teams team
    LEFT JOIN players.leaderboard_team_observations observation
      ON observation.brawlhalla_id_one = LEAST(team.brawlhalla_id_one, team.brawlhalla_id_two)
      AND observation.brawlhalla_id_two = GREATEST(team.brawlhalla_id_one, team.brawlhalla_id_two)
    WHERE team.brawlhalla_id = ${brawlhallaId}
    ORDER BY team.ordinal
  `
}

export async function readSoloQueueRows(sql: Queryable, brawlhallaId: number): Promise<SoloQueueRow[]> {
  return sql<SoloQueueRow[]>`
    SELECT solo.second_player_id, solo.team_name, solo.rating, solo.peak_rating, solo.tier, solo.wins,
           solo.games, solo.region, solo.global_rank,
           observation.rating AS observation_rating, observation.peak_rating AS observation_peak_rating,
           observation.tier AS observation_tier, observation.wins AS observation_wins,
           observation.games AS observation_games, observation.observed_at AS observation_observed_at
    FROM players.ranked_solo_queue solo
    LEFT JOIN players.leaderboard_solo_queue_observations observation USING (brawlhalla_id)
    WHERE solo.brawlhalla_id = ${brawlhallaId}
    ORDER BY ordinal
  `
}

// newest first. a player who plays a lot gets dozens of ladder points a day, so past the last week only the last one of
// each day is read. the ladder is down for its reset at the end of a season until 16:00 UTC, and these days start then, so
// none holds points of two seasons
export async function readHistoryRows(sql: Queryable, brawlhallaId: number): Promise<HistoryRow[]> {
  return sql<HistoryRow[]>`
    WITH ladder AS (
      SELECT DISTINCT ON (slot) slot, rating, peak_rating, tier, wins, games, observed_at
      FROM (
        SELECT *, CASE
          WHEN observed_at >= now() - interval '7 days' THEN observed_at
          ELSE date_bin('1 day', observed_at, '2026-01-01T16:00:00Z')
        END AS slot
        FROM players.standing_history
        WHERE brawlhalla_id_one = ${brawlhallaId} AND brawlhalla_id_two = 0 AND mode = '1v1' AND rating > 0
      ) points
      ORDER BY slot, observed_at DESC
    )
    SELECT rating, peak_rating, tier, wins, games, recorded_at, history_source, ladder_games, ladder_tier,
           ladder_observed_at
    FROM (
      SELECT refresh.rating, refresh.peak_rating, refresh.tier, refresh.wins, refresh.games, refresh.recorded_at,
             refresh.history_source, refresh.source_order, refresh.id,
             before.games AS ladder_games, before.tier AS ladder_tier, before.observed_at AS ladder_observed_at
      FROM players.ranked_rating_history refresh
      LEFT JOIN LATERAL (
        SELECT games, tier, observed_at
        FROM players.standing_history
        WHERE brawlhalla_id_one = ${brawlhallaId} AND brawlhalla_id_two = 0 AND mode = '1v1' AND rating > 0
          AND observed_at <= refresh.recorded_at
        ORDER BY observed_at DESC
        LIMIT 1
      ) before ON true
      WHERE refresh.brawlhalla_id = ${brawlhallaId}
      UNION ALL
      SELECT rating, peak_rating, tier, wins, games, observed_at, 'ladder', NULL, NULL, NULL, NULL, NULL
      FROM ladder
    ) history
    ORDER BY recorded_at DESC, source_order DESC NULLS LAST, id DESC
    LIMIT ${maximumRatingHistoryPoints}
  `
}

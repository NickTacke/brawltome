import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import type { SeasonPicks } from '@brawltome/player'

export type CollectedPlayer = {
  brawlhallaId: number
  region?: SeasonPicks['region'] | 'MOON'
  rating?: number
  observedAt: string
  legends: SeasonPicks['legends']
}

// thirty players whose game counts fell on that day, which is how a season start is found
export async function insertReset({ sql }: Database, { firstId, day }: { firstId: number; day: string }) {
  await sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    SELECT brawlhalla_id, 'Reset Player', ${day}, ${day}, 'EU', 1500, 1500, 'Gold 1', 1, 2
    FROM generate_series(${firstId}::int, ${firstId + 29}::int) AS brawlhalla_id
  `

  await sql`
    INSERT INTO players.ranked_rating_history (brawlhalla_id, rating, peak_rating, tier, wins, games, recorded_at)
    SELECT brawlhalla_id, 1500, 1500, 'Gold 1', 1, games, ${day}::timestamptz - days_before * interval '1 day'
    FROM generate_series(${firstId}::int, ${firstId + 29}::int) AS brawlhalla_id
    CROSS JOIN (VALUES (40, 7), (2, 0)) AS points (games, days_before)
  `
}

export async function insertRefreshedPlayer(
  { sql }: Database,
  { brawlhallaId, region = 'EU', rating = 2100, observedAt, legends }: CollectedPlayer,
) {
  await sql`
    INSERT INTO players.ranked_profiles
      (brawlhalla_id, player_name, checked_at, last_success_at, region, rating, peak_rating, tier, wins, games)
    VALUES (${brawlhallaId}, 'Player', ${observedAt}, ${observedAt}, ${region}, ${rating}, ${rating}, 'Diamond', 1, 2)
  `

  for (const [ordinal, { legendId, games, wins }] of legends.entries()) {
    await sql`
      INSERT INTO players.ranked_legends
        (brawlhalla_id, ordinal, legend_id, legend_name_key, rating, peak_rating, tier, wins, games)
      VALUES (${brawlhallaId}, ${ordinal}, ${legendId}, 'legend', 1500, 1500, 'Gold 1', ${wins}, ${games})
    `
  }
}

async function insertGeneration({ sql }: Database): Promise<string> {
  const id = randomUUID()

  await sql`
    INSERT INTO statistics.cohort_generations
      (id, methodology_version, source_generation_id, source_observed_at, observation_window_starts_at,
       observation_window_ends_at, source_domain, quota_units_per_window, quota_window_seconds,
       requests_per_player, max_attempts_per_request, selected_players, planned_requests,
       maximum_source_attempts, minimum_capacity_seconds, observation_window_seconds, evidence_state)
    VALUES (${id}, 'full-launch-cohort-v2', ${randomUUID()}, now(), now(), now() + interval '7 days',
      'brawlhalla-v1', 150, 900, 2, 3, 0, 0, 0, 0, 604800, 'ready')
  `

  return id
}

// a run of its own that collected one region, with the ranked observation of each player
export async function insertCollectedRun(
  database: Database,
  { region = 'EU', players }: { region?: SeasonPicks['region']; players: CollectedPlayer[] },
) {
  const { sql } = database
  const generationId = await insertGeneration(database)
  const cohortId = randomUUID()

  await sql`
    INSERT INTO statistics.cohorts
      (id, generation_id, tracer_key, methodology_version, source_snapshot_id, source_generation_id,
       source_observed_at, region, bracket, sample_cap, minimum_evidence_players, eligible_players,
       selected_players, evidence_state)
    VALUES (${cohortId}, ${generationId}, ${`${generationId}:${region}:Diamond+`}, 'full-launch-cohort-v2', ${randomUUID()},
      ${randomUUID()}, now(), ${region}, 'Diamond+', 750, 125, 125, 125, 'ready')
  `

  for (const [index, { brawlhallaId, rating = 2100, observedAt, legends }] of players.entries()) {
    const ordinal = index + 1

    await sql`
      INSERT INTO statistics.cohort_members (cohort_id, brawlhalla_id, ordinal, source_rating, selection_hash)
      VALUES (${cohortId}, ${brawlhallaId}, ${ordinal}, 2100, ${ordinal.toString(16).padStart(64, '0')})
    `

    await insertObservation(database, {
      cohortId,
      brawlhallaId,
      product: 'ranked',
      observedAt,
      evidence: { rating, legends },
    })
  }
}

type Observation = {
  cohortId: string
  brawlhallaId: number
  product: 'ranked' | 'lifetime'
  observedAt: string
  evidence: { rating: number; legends: SeasonPicks['legends'] } | { legends: [] }
}

async function insertObservation(
  { sql }: Database,
  { cohortId, brawlhallaId, product, observedAt, evidence }: Observation,
) {
  await sql`
    INSERT INTO statistics.collection_operations (cohort_id, brawlhalla_id, product, operation_id)
    VALUES (${cohortId}, ${brawlhallaId}, ${product}, ${randomUUID()})
  `

  await sql`
    INSERT INTO statistics.observations
      (cohort_id, brawlhalla_id, product, effect_operation_id, operation_key, lease_token, observed_at,
       evidence_version, evidence)
    VALUES (${cohortId}, ${brawlhallaId}, ${product}, ${randomUUID()}, ${randomUUID()}, 1, ${observedAt}, 1,
      ${sql.json(evidence)})
  `
}

// the runs collect a player's career next to their season, which says nothing about their ranked picks
export async function insertCareer(database: Database, brawlhallaId: number, observedAt: string) {
  const [member] = await database.sql<Array<{ cohort_id: string }>>`
    SELECT cohort_id FROM statistics.cohort_members WHERE brawlhalla_id = ${brawlhallaId} LIMIT 1
  `

  if (!member) {
    throw new Error(`player ${brawlhallaId} was never collected`)
  }

  await insertObservation(database, {
    cohortId: member.cohort_id,
    brawlhallaId,
    product: 'lifetime',
    observedAt,
    evidence: { legends: [] },
  })
}

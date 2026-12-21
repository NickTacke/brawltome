import type { Database } from '@brawltome/foundation'
import type { SeasonPicks } from '@brawltome/player'

type CollectedPicksRow = {
  brawlhalla_id: number
  region: SeasonPicks['region']
  observed_at: Date
  legends: SeasonPicks['legends']
}

type CollectedBetween = { from: string; to: string; ratingFloor: number }

// the newest ranked observation of each collected player in that time, whichever run or board they were on
export async function readCollectedPicks(
  database: Database,
  { from, to, ratingFloor }: CollectedBetween,
): Promise<SeasonPicks[]> {
  const rows = await database.sql<CollectedPicksRow[]>`
    WITH newest AS (
      SELECT DISTINCT ON (observation.brawlhalla_id)
             observation.brawlhalla_id, cohort.region, observation.observed_at, observation.evidence
      FROM statistics.observations observation
      JOIN statistics.cohorts cohort ON cohort.id = observation.cohort_id
      WHERE observation.product = 'ranked'
        AND observation.observed_at >= ${from}
        AND observation.observed_at < ${to}
        AND (observation.evidence->>'rating')::int >= ${ratingFloor}
      ORDER BY observation.brawlhalla_id, observation.observed_at DESC
    )
    SELECT newest.brawlhalla_id::int, newest.region, newest.observed_at,
           jsonb_agg(jsonb_build_object(
             'legendId', legend->'legendId', 'games', legend->'games', 'wins', legend->'wins'
           )) AS legends
    FROM newest
    CROSS JOIN LATERAL jsonb_array_elements(newest.evidence->'legends') AS legend
    WHERE (legend->>'games')::int > 0
    GROUP BY newest.brawlhalla_id, newest.region, newest.observed_at
  `

  return rows.map((row) => ({
    brawlhallaId: row.brawlhalla_id,
    region: row.region,
    observedAt: row.observed_at,
    legends: row.legends,
  }))
}

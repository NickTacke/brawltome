import type { Database } from '@brawltome/foundation'
import type { LadderPlayer, SeasonPicks } from '@brawltome/player'
import type { CheckedPlayer } from '../domain/season-picks-plan'
import type { RankedEvidence } from '../source'

type PicksRead = { startsAt: string; player: LadderPlayer; checkedAt: Date }

// what these players picked in the season that started at from. rows seen after its end hold games of the next one, and a read without
// legends must not hide what another source knows
export function readStoredPicks(
  database: Database,
  { from, to, playerIds }: { from: string; to: string; playerIds: number[] },
): Promise<SeasonPicks[]> {
  return database.sql<SeasonPicks[]>`
    SELECT brawlhalla_id AS "brawlhallaId", region, observed_at AS "observedAt", legends
    FROM statistics.season_picks
    WHERE season_starts_at = ${from}
      AND observed_at < ${to}
      AND brawlhalla_id = ANY(${playerIds}::int[])
      AND jsonb_array_length(legends) > 0
  `
}

export function readCheckedPlayers(database: Database, startsAt: string): Promise<CheckedPlayer[]> {
  return database.sql<CheckedPlayer[]>`
    SELECT brawlhalla_id AS "brawlhallaId", region, checked_at AS "checkedAt", observed_at AS "observedAt", rating,
           coalesce(legends -> 0 ? 'rating', true) AS "hasLegendRatings"
    FROM statistics.season_picks
    WHERE season_starts_at = ${startsAt}
  `
}

// notes that the player was tried and keeps what is known about them
export async function postponePicks(database: Database, { startsAt, player, checkedAt }: PicksRead): Promise<void> {
  await database.sql`
    INSERT INTO statistics.season_picks (season_starts_at, brawlhalla_id, region, checked_at)
    VALUES (${startsAt}, ${player.brawlhallaId}, ${player.region}, ${checkedAt})
    ON CONFLICT (season_starts_at, brawlhalla_id) DO UPDATE SET checked_at = EXCLUDED.checked_at
  `
}

// a new season is only noticed a while after it started, and until then its first games come in under the old one.
// games on a legend only grow within a season, so a read that has fewer on any of them is from the next one, and never
// replaces what is there. for a player who wasn't there yet nothing gives it away but observed_at
export async function savePicks(
  database: Database,
  { startsAt, player, checkedAt, evidence }: PicksRead & { evidence: RankedEvidence },
): Promise<void> {
  const legends = evidence.legends
    .filter(({ games }) => games > 0)
    .map(({ legendId, games, wins, rating, peakRating }) => ({ legendId, games, wins, rating, peakRating }))

  const { count } = await database.sql`
    INSERT INTO statistics.season_picks
      (season_starts_at, brawlhalla_id, region, checked_at, observed_at, rating, legends)
    VALUES (${startsAt}, ${player.brawlhallaId}, ${player.region}, ${checkedAt}, ${checkedAt}, ${evidence.rating},
      ${database.sql.json(legends)})
    ON CONFLICT (season_starts_at, brawlhalla_id) DO UPDATE
      SET region = EXCLUDED.region, checked_at = EXCLUDED.checked_at, observed_at = EXCLUDED.observed_at,
          rating = EXCLUDED.rating, legends = EXCLUDED.legends
      WHERE NOT EXISTS (
        SELECT
        FROM jsonb_to_recordset(season_picks.legends) AS known ("legendId" int, games int)
        LEFT JOIN jsonb_to_recordset(EXCLUDED.legends) AS latest ("legendId" int, games int) USING ("legendId")
        WHERE coalesce(latest.games, 0) < known.games
      )
  `

  if (count === 0) {
    await postponePicks(database, { startsAt, player, checkedAt })
  }
}

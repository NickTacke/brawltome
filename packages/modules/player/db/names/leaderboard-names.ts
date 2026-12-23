import type { Database, Queryable } from '@brawltome/foundation'
import { isUsablePlayerName } from '../../domain/canonical-name'
import { decodeV0CareerNameCandidate } from '../../source/career-snapshot'

export type LeaderboardPlayerName = { brawlhallaId: number; name: string }

type ChangedRow = { brawlhalla_id: number; player_name: string; previous_name: string | null }

const INT32_MAX = 2_147_483_647

function leaderboardNamesById(players: readonly LeaderboardPlayerName[]): Map<number, string> {
  const names = new Map<number, string>()

  for (const { brawlhallaId, name } of players) {
    if (!Number.isSafeInteger(brawlhallaId) || brawlhallaId < 1 || brawlhallaId > INT32_MAX) {
      continue
    }

    // ranking substitutes this placeholder for blank V1 usernames; it is not a name the player chose
    if (name === `Name unavailable #${brawlhallaId}` || !isUsablePlayerName(name, brawlhallaId)) {
      continue
    }

    if (!names.has(brawlhallaId)) {
      names.set(brawlhallaId, name)
    }
  }

  return names
}

async function republishToDiscovery(sql: Queryable, brawlhallaIds: number[]): Promise<void> {
  await sql`
    WITH version AS (
      UPDATE players.discovery_state
      SET source_version = source_version + 1
      WHERE singleton
      RETURNING source_version
    )
    INSERT INTO players.discovery_outbox (brawlhalla_id, source_version)
    SELECT changed.brawlhalla_id, version.source_version
    FROM unnest(${brawlhallaIds}::integer[]) AS changed(brawlhalla_id)
    CROSS JOIN version
  `
}

export function createPostgresLeaderboardPlayerNames(database: Database) {
  const client = database.sql

  return {
    // only identities whose leaderboard name changed or was never observed are written, so a steady scan touches no
    // rows and enqueues no discovery facts
    async applyLeaderboardNames(input: {
      observedAt: Date
      players: readonly LeaderboardPlayerName[]
    }): Promise<{ changed: number }> {
      const names = leaderboardNamesById(input.players)

      if (names.size === 0) {
        return { changed: 0 }
      }

      const sortedNames = [...names].sort(([left], [right]) => left - right)
      const brawlhallaIds = sortedNames.map(([brawlhallaId]) => brawlhallaId)
      const playerNames = sortedNames.map(([, playerName]) => playerName)
      const repairedNames = playerNames.map((name) => decodeV0CareerNameCandidate(name) ?? '')

      return client.begin(async (sql) => {
        await sql`SELECT pg_advisory_xact_lock(hashtext('players.leaderboard_name_observations'))`

        const changed = await sql<ChangedRow[]>`
          WITH input AS (
            SELECT brawlhalla_id, player_name, NULLIF(repaired_name, '') AS repaired_name
            FROM unnest(${brawlhallaIds}::integer[], ${playerNames}::text[], ${repairedNames}::text[])
              AS input(brawlhalla_id, player_name, repaired_name)
          ),
          resolved AS (
            SELECT input.brawlhalla_id,
                   CASE WHEN input.repaired_name IS NOT NULL AND input.repaired_name IN (
                     SELECT player_name FROM players.ranked_profiles
                     WHERE brawlhalla_id = input.brawlhalla_id AND player_name IS NOT NULL
                     UNION ALL
                     SELECT player_name FROM players.career_profiles
                     WHERE brawlhalla_id = input.brawlhalla_id AND player_name IS NOT NULL
                     UNION ALL
                     SELECT display_alias FROM players.discovery_aliases WHERE brawlhalla_id = input.brawlhalla_id
                     UNION ALL
                     SELECT player_name FROM players.legacy_discovery_profiles WHERE brawlhalla_id = input.brawlhalla_id
                     UNION ALL
                     SELECT display_alias FROM players.legacy_discovery_aliases WHERE brawlhalla_id = input.brawlhalla_id
                     UNION ALL
                     SELECT player_name FROM players.legacy_profile_discovery WHERE brawlhalla_id = input.brawlhalla_id
                     UNION ALL
                     SELECT player_name FROM players.leaderboard_name_observations
                     WHERE brawlhalla_id = input.brawlhalla_id
                   ) THEN input.repaired_name ELSE input.player_name END AS player_name
            FROM input
          ),
          pending AS MATERIALIZED (
            SELECT resolved.brawlhalla_id, resolved.player_name, observation.player_name AS previous_observation
            FROM resolved
            LEFT JOIN players.leaderboard_name_observations observation USING (brawlhalla_id)
            WHERE observation.brawlhalla_id IS NULL
               OR (observation.player_name <> resolved.player_name AND observation.observed_at < ${input.observedAt})
          ),
          changed AS (
            SELECT pending.brawlhalla_id, pending.player_name,
                   CASE
                     -- A live V0 name stays canonical, so the former leaderboard name becomes the alias instead.
                     WHEN live.v0_names IS NOT NULL THEN
                       CASE WHEN NOT EXISTS (
                         SELECT 1 FROM unnest(live.v0_names) AS v0_name
                         WHERE players.names_match(v0_name, pending.previous_observation)
                       ) THEN pending.previous_observation END
                     WHEN previous.observed_at < ${input.observedAt} THEN previous.player_name
                   END AS previous_name
            FROM pending
            LEFT JOIN LATERAL (
              SELECT array_agg(live_name) AS v0_names
              FROM (
                SELECT player_name AS live_name FROM players.ranked_profiles
                WHERE brawlhalla_id = pending.brawlhalla_id AND last_success_at IS NOT NULL
                  AND player_name IS NOT NULL
                UNION ALL
                SELECT player_name FROM players.career_profiles
                WHERE brawlhalla_id = pending.brawlhalla_id AND last_success_at IS NOT NULL
                  AND player_name IS NOT NULL AND snapshot_source <> 'legacy-v2'
              ) live_names
              HAVING count(*) > 0
            ) live ON true
            LEFT JOIN LATERAL (
              SELECT candidate.player_name, candidate.observed_at
              FROM (
                SELECT player_name, last_success_at AS observed_at, 0 AS priority FROM players.career_profiles
                WHERE brawlhalla_id = pending.brawlhalla_id AND last_success_at IS NOT NULL
                  AND player_name IS NOT NULL
                UNION ALL
                SELECT player_name, last_success_at, 1 FROM players.ranked_profiles
                WHERE brawlhalla_id = pending.brawlhalla_id AND last_success_at IS NOT NULL
                  AND player_name IS NOT NULL
                UNION ALL
                SELECT player_name, observed_at, 2 FROM players.leaderboard_name_observations
                WHERE brawlhalla_id = pending.brawlhalla_id
              ) candidate
              ORDER BY candidate.observed_at DESC, candidate.priority
              LIMIT 1
            ) previous ON true
          ),
          written AS (
            INSERT INTO players.leaderboard_name_observations AS current (brawlhalla_id, player_name, observed_at)
            SELECT brawlhalla_id, player_name, ${input.observedAt} FROM changed ORDER BY brawlhalla_id
            ON CONFLICT (brawlhalla_id) DO UPDATE SET
              player_name = EXCLUDED.player_name,
              observed_at = EXCLUDED.observed_at,
              -- Lets name verification spot a rename V1 itself saw.
              previous_player_name = current.player_name
            WHERE current.observed_at < EXCLUDED.observed_at
            RETURNING brawlhalla_id
          )
          SELECT changed.brawlhalla_id, changed.player_name, changed.previous_name
          FROM changed JOIN written USING (brawlhalla_id)
          ORDER BY changed.brawlhalla_id
        `

        if (changed.length === 0) {
          return { changed: 0 }
        }

        const aliases = changed.filter(
          (row): row is ChangedRow & { previous_name: string } =>
            !!row.previous_name &&
            row.previous_name !== row.player_name &&
            decodeV0CareerNameCandidate(row.previous_name) !== row.player_name &&
            isUsablePlayerName(row.previous_name, row.brawlhalla_id),
        )

        if (aliases.length > 0) {
          // the outbox insert below already covers these identities, so skip the per-row alias trigger
          await sql`SELECT set_config('players.suppress_discovery_outbox', 'on', true)`

          await sql`
            INSERT INTO players.discovery_aliases (brawlhalla_id, normalized_alias, display_alias, observed_at)
            SELECT brawlhalla_id, normalized_alias, display_alias, ${input.observedAt}
            FROM unnest(
              ${aliases.map(({ brawlhalla_id }) => brawlhalla_id)}::integer[],
              ${aliases.map(({ previous_name }) => previous_name.toLowerCase())}::text[],
              ${aliases.map(({ previous_name }) => previous_name)}::text[]
            ) AS alias(brawlhalla_id, normalized_alias, display_alias)
            ON CONFLICT (brawlhalla_id, normalized_alias) DO UPDATE
            SET display_alias = EXCLUDED.display_alias, observed_at = EXCLUDED.observed_at
          `

          await sql`SELECT set_config('players.suppress_discovery_outbox', 'off', true)`
        }

        await republishToDiscovery(
          sql,
          changed.map(({ brawlhalla_id }) => brawlhalla_id),
        )

        return { changed: changed.length }
      })
    },

    // for boards whose rows can carry a name the player has since changed: it is better than no name at all, but never
    // replaces one we have
    async fillMissingLeaderboardNames(input: {
      observedAt: Date
      players: readonly LeaderboardPlayerName[]
    }): Promise<{ changed: number }> {
      const names = [...leaderboardNamesById(input.players)].sort(([left], [right]) => left - right)

      if (names.length === 0) {
        return { changed: 0 }
      }

      return client.begin(async (sql) => {
        const filled = await sql<Array<{ brawlhalla_id: number }>>`
          INSERT INTO players.leaderboard_name_observations (brawlhalla_id, player_name, observed_at)
          SELECT input.brawlhalla_id, input.player_name, ${input.observedAt}
          FROM unnest(
            ${names.map(([brawlhallaId]) => brawlhallaId)}::integer[],
            ${names.map(([, name]) => name)}::text[]
          ) AS input(brawlhalla_id, player_name)
          -- some imported rows hold the placeholder "Player <id>", which is no name either
          WHERE NOT EXISTS (
            SELECT FROM (
              SELECT player_name FROM players.leaderboard_name_observations WHERE brawlhalla_id = input.brawlhalla_id
              UNION ALL
              SELECT player_name FROM players.ranked_profiles WHERE brawlhalla_id = input.brawlhalla_id
              UNION ALL
              SELECT player_name FROM players.career_profiles WHERE brawlhalla_id = input.brawlhalla_id
              UNION ALL
              SELECT player_name FROM players.legacy_discovery_profiles WHERE brawlhalla_id = input.brawlhalla_id
              UNION ALL
              SELECT player_name FROM players.legacy_profile_discovery WHERE brawlhalla_id = input.brawlhalla_id
            ) known
            WHERE known.player_name <> 'Player ' || input.brawlhalla_id
          )
          ORDER BY input.brawlhalla_id
          ON CONFLICT (brawlhalla_id) DO NOTHING
          RETURNING brawlhalla_id
        `

        if (filled.length > 0) {
          await republishToDiscovery(
            sql,
            filled.map(({ brawlhalla_id }) => brawlhalla_id),
          )
        }

        return { changed: filled.length }
      })
    },

    async referenceById(
      brawlhallaId: number,
    ): Promise<{ brawlhallaId: number; name: string; observedAt: Date } | null> {
      const [observation] = await client<Array<{ brawlhalla_id: number; player_name: string; observed_at: Date }>>`
        SELECT brawlhalla_id, player_name, observed_at
        FROM players.leaderboard_name_observations
        WHERE brawlhalla_id = ${brawlhallaId}
      `

      return observation
        ? {
            brawlhallaId: observation.brawlhalla_id,
            name: observation.player_name,
            observedAt: observation.observed_at,
          }
        : null
    },
  }
}

export type PostgresLeaderboardPlayerNames = ReturnType<typeof createPostgresLeaderboardPlayerNames>

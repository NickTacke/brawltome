import type { Queryable } from '@brawltome/foundation'
import type { TeammateName } from '../../domain/teammate-names'

// a team name is a hint for name verification, not a fact: about one in nine doesn't match the name V0 gives the
// teammate at the same time
export async function recordTeammateNameSignals(
  sql: Queryable,
  input: { profileBrawlhallaId: number; observedAt: Date; names: readonly TeammateName[] },
): Promise<{ recorded: number }> {
  if (input.names.length === 0) {
    return { recorded: 0 }
  }

  const brawlhallaIds = input.names.map(({ brawlhallaId }) => brawlhallaId)
  const playerNames = input.names.map(({ playerName }) => playerName)

  const recorded = await sql<Array<{ brawlhalla_id: number }>>`
    WITH input AS (
      SELECT DISTINCT ON (brawlhalla_id) brawlhalla_id, player_name
      FROM unnest(${brawlhallaIds}::integer[], ${playerNames}::text[]) AS input(brawlhalla_id, player_name)
      ORDER BY brawlhalla_id
    ),
    known_names AS (
      SELECT brawlhalla_id, player_name, last_success_at IS NOT NULL AS is_live
      FROM players.ranked_profiles
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[]) AND player_name IS NOT NULL
      UNION ALL
      SELECT brawlhalla_id, player_name, last_success_at IS NOT NULL AND snapshot_source <> 'legacy-v2'
      FROM players.career_profiles
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[]) AND player_name IS NOT NULL
      UNION ALL
      SELECT brawlhalla_id, display_alias, false
      FROM players.discovery_aliases
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[])
      UNION ALL
      SELECT brawlhalla_id, player_name, false
      FROM players.legacy_discovery_profiles
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[])
      UNION ALL
      SELECT brawlhalla_id, display_alias, false
      FROM players.legacy_discovery_aliases
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[])
      UNION ALL
      SELECT brawlhalla_id, player_name, false
      FROM players.legacy_profile_discovery
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[])
      UNION ALL
      -- already searchable, and it waits for its own check
      SELECT brawlhalla_id, player_name, false
      FROM players.leaderboard_name_observations
      WHERE brawlhalla_id = ANY(${brawlhallaIds}::integer[])
    ),
    unseen AS (
      SELECT input.brawlhalla_id, input.player_name
      FROM input
      JOIN known_names known USING (brawlhalla_id)
      GROUP BY input.brawlhalla_id, input.player_name
      -- verification compares with a live V0 name, and a name the teammate already had is not news: an old name
      -- is what a stale team name carries
      HAVING bool_or(known.is_live)
        AND NOT bool_or(players.names_match(btrim(known.player_name), input.player_name))
    )
    INSERT INTO players.teammate_name_signals AS current
      (brawlhalla_id, player_name, profile_brawlhalla_id, observed_at)
    -- ordered, so two refreshes that share teammates lock their rows in the same order
    SELECT brawlhalla_id, player_name, ${input.profileBrawlhallaId}, ${input.observedAt}
    FROM unseen ORDER BY brawlhalla_id
    ON CONFLICT (brawlhalla_id) DO UPDATE SET
      player_name = EXCLUDED.player_name,
      profile_brawlhalla_id = EXCLUDED.profile_brawlhalla_id,
      observed_at = EXCLUDED.observed_at
    -- the same name again moves the time: verification remembers what V0 disproved, and after its recheck time
    -- it checks a name only if a team name still showed it since the last V0 refresh
    WHERE current.observed_at < EXCLUDED.observed_at
    RETURNING brawlhalla_id
  `

  return { recorded: recorded.length }
}

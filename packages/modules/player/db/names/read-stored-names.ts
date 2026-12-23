import type { Queryable } from '@brawltome/foundation'
import type { CanonicalPlayerNameEvidence } from '../../domain/canonical-name'
import type { StoredPlayerNames } from '../../domain/player-names'

type NameSource = 'ranked' | 'career' | 'leaderboard' | 'imported' | 'imported-profile'

type NameRow = {
  brawlhalla_id: number
  source: NameSource
  player_name: string
  seen_at: Date | null
  is_legacy: boolean
}

type AliasRow = { brawlhalla_id: number; display_alias: string }

function onlyAsked(sql: Queryable, brawlhallaIds: readonly number[] | undefined) {
  return brawlhallaIds ? sql`brawlhalla_id = ANY(${[...brawlhallaIds]}::integer[])` : sql`true`
}

function readNameRows(sql: Queryable, brawlhallaIds?: readonly number[]) {
  const asked = onlyAsked(sql, brawlhallaIds)

  return sql<NameRow[]>`
    SELECT brawlhalla_id, 'ranked' AS source, player_name, last_success_at AS seen_at, false AS is_legacy
    FROM players.ranked_profiles
    WHERE player_name IS NOT NULL AND ${asked}
    UNION ALL
    SELECT brawlhalla_id, 'career', player_name, last_success_at, snapshot_source = 'legacy-v2'
    FROM players.career_profiles
    WHERE player_name IS NOT NULL AND ${asked}
    UNION ALL
    SELECT brawlhalla_id, 'leaderboard', player_name, observed_at, false
    FROM players.leaderboard_name_observations
    WHERE ${asked}
    UNION ALL
    SELECT brawlhalla_id, 'imported', player_name, NULL, true
    FROM players.legacy_discovery_profiles
    WHERE ${asked}
    UNION ALL
    SELECT brawlhalla_id, 'imported-profile', player_name, NULL, true
    FROM players.legacy_profile_discovery
    WHERE ${asked}
  `
}

// newest first, the V2 import's after our own
function readAliasRows(sql: Queryable, brawlhallaIds?: readonly number[]) {
  const asked = onlyAsked(sql, brawlhallaIds)

  return sql<AliasRow[]>`
    SELECT brawlhalla_id, display_alias
    FROM (
      SELECT brawlhalla_id, display_alias, normalized_alias, observed_at, 0 AS source_rank
      FROM players.discovery_aliases
      WHERE ${asked}
      UNION ALL
      SELECT brawlhalla_id, display_alias, normalized_alias, observed_at, 1
      FROM players.legacy_discovery_aliases
      WHERE ${asked}
    ) aliases
    ORDER BY source_rank, observed_at DESC, normalized_alias
  `
}

function storedNames(names: readonly NameRow[], aliases: readonly AliasRow[]): StoredPlayerNames {
  const rowOf = (source: NameSource) => names.find((row) => row.source === source)

  const evidenceOf = (source: NameSource): CanonicalPlayerNameEvidence | null => {
    const row = rowOf(source)

    return row ? { name: row.player_name, observedAt: row.seen_at, legacy: row.is_legacy } : null
  }

  return {
    ranked: evidenceOf('ranked'),
    career: evidenceOf('career'),
    leaderboard: evidenceOf('leaderboard'),
    imported: (rowOf('imported') ?? rowOf('imported-profile'))?.player_name ?? null,
    aliases: aliases.map(({ display_alias }) => display_alias),
  }
}

// only players with a name somewhere, and all of those when no ids are given
export async function readStoredNames(
  sql: Queryable,
  brawlhallaIds?: readonly number[],
): Promise<Map<number, StoredPlayerNames>> {
  const [nameRows, aliasRows] = await Promise.all([readNameRows(sql, brawlhallaIds), readAliasRows(sql, brawlhallaIds)])
  const namesById = Map.groupBy(nameRows, ({ brawlhalla_id }) => brawlhalla_id)
  const aliasesById = Map.groupBy(aliasRows, ({ brawlhalla_id }) => brawlhalla_id)

  return new Map(
    [...namesById].map(([brawlhallaId, names]) => [
      brawlhallaId,
      storedNames(names, aliasesById.get(brawlhallaId) ?? []),
    ]),
  )
}

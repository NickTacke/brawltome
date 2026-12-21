import type { Sql } from '@brawltome/foundation'
import type { ClanSearchHit } from '../domain/model'
import { normalizeDiscoveryTerm } from '../domain/model'

export async function searchClans(client: Sql, rawQuery: string): Promise<ClanSearchHit[]> {
  const query = normalizeDiscoveryTerm(rawQuery)

  if ([...query].length < 2) {
    return []
  }

  const upperBound = `${query}\u{10ffff}`

  const rows = await client<
    Array<{ entity_id: number; canonical_name: string; clan_xp: string; member_count: number }>
  >`
    SELECT term.entity_id, term.canonical_name, term.clan_xp::text, term.member_count
    FROM discovery.terms term
    JOIN discovery.generations generation
      ON generation.entity_kind = term.entity_kind
     AND generation.generation_id = term.generation_id AND generation.active
    WHERE term.entity_kind = 'clan'
      AND term.normalized_term >= ${query} COLLATE "C"
      AND term.normalized_term < ${upperBound} COLLATE "C"
    ORDER BY (term.normalized_term = ${query} COLLATE "C") DESC,
             term.clan_xp DESC, term.entity_id
    LIMIT 5
  `

  return rows.map((row) => ({
    clanId: row.entity_id,
    clanName: row.canonical_name,
    clanXp: row.clan_xp,
    memberCount: row.member_count,
  }))
}

import type { Queryable } from '@brawltome/foundation'
import type { ClanDiscoveryFact, ProjectionSnapshotStream } from '../domain/model'
import { normalizeDiscoveryTerm } from '../domain/model'

export async function replaceClan(
  sql: Queryable,
  generationId: string,
  fact: ClanDiscoveryFact | null,
  clanId: number,
) {
  await sql`
    DELETE FROM discovery.terms
    WHERE entity_kind = 'clan' AND generation_id = ${generationId} AND entity_id = ${clanId}
  `

  if (!fact) {
    return
  }

  const normalized = normalizeDiscoveryTerm(fact.clanName)

  if (!normalized) {
    return
  }

  await sql`
    INSERT INTO discovery.terms
      (entity_kind, generation_id, entity_id, term_kind, display_term, normalized_term,
       canonical_name, clan_xp, member_count)
    VALUES
      ('clan', ${generationId}, ${fact.clanId}, 'canonical', ${fact.clanName}, ${normalized},
       ${fact.clanName}, ${fact.clanXp}, ${fact.memberCount})
  `
}

export async function insertClanTerms(
  sql: Queryable,
  generationId: string,
  stream: ProjectionSnapshotStream<ClanDiscoveryFact>,
): Promise<void> {
  for await (const clan of stream.facts()) {
    await replaceClan(sql, generationId, clan, clan.clanId)
  }
}

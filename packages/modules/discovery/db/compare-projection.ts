import type { Queryable } from '@brawltome/foundation'
import type { ProjectionOwner } from '../domain/model'
import type { ComparableTerm, ReconciliationSnapshot, TermGroup } from '../domain/reconciliation-terms'
import { compareTermGroups } from '../domain/reconciliation-terms'

type ProjectedTermRow = {
  entity_id: number
  term_kind: string
  display_term: string
  normalized_term: string
  canonical_name: string
  region: string | null
  rating: number | null
  view_count: number | null
  best_legend_name_key: string | null
  clan_xp: string | null
  member_count: number | null
}

function comparableTerm(row: ProjectedTermRow): ComparableTerm {
  return {
    entityId: row.entity_id,
    termKind: row.term_kind,
    displayTerm: row.display_term,
    normalizedTerm: row.normalized_term,
    canonicalName: row.canonical_name,
    region: row.region,
    rating: row.rating,
    viewCount: row.view_count,
    bestLegendNameKey: row.best_legend_name_key,
    clanXp: row.clan_xp,
    memberCount: row.member_count,
  }
}

async function* projectedTermGroups(sql: Queryable, owner: ProjectionOwner): AsyncGenerator<TermGroup, void> {
  let entityId: number | null = null
  let terms: ComparableTerm[] = []

  const query = sql<ProjectedTermRow[]>`
    SELECT term.entity_id, term.term_kind, term.display_term, term.normalized_term,
           term.canonical_name, term.region, term.rating, term.view_count,
           term.best_legend_name_key, term.clan_xp::text, term.member_count
    FROM discovery.terms term
    JOIN discovery.generations generation
      ON generation.entity_kind = term.entity_kind
     AND generation.generation_id = term.generation_id AND generation.active
    WHERE term.entity_kind = ${owner}
    ORDER BY term.entity_id, term.term_kind COLLATE "C", term.normalized_term COLLATE "C",
             term.display_term COLLATE "C"
  `

  for await (const rows of query.cursor(1_000)) {
    for (const row of rows) {
      if (entityId !== null && row.entity_id !== entityId) {
        yield { entityId, terms }
        terms = []
      }

      entityId = row.entity_id
      terms.push(comparableTerm(row))
    }
  }

  if (entityId !== null) {
    yield { entityId, terms }
  }
}

export function compareProjection(sql: Queryable, snapshot: ReconciliationSnapshot) {
  return compareTermGroups(snapshot, projectedTermGroups(sql, snapshot.owner))
}

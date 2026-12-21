import type { Queryable } from '@brawltome/foundation'
import type { PlayerDiscoveryFact, ProjectionOwner, ProjectionSnapshotStream } from '../domain/model'
import { playerSearchTerms } from '../domain/model'

type TermRow = {
  entity_kind: ProjectionOwner
  generation_id: string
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

const termInsertBatchSize = 4_000

function playerTermRows(generationId: string, fact: PlayerDiscoveryFact): TermRow[] {
  return playerSearchTerms(fact).map((term) => ({
    entity_kind: 'player',
    generation_id: generationId,
    entity_id: fact.brawlhallaId,
    term_kind: term.kind,
    display_term: term.display,
    normalized_term: term.normalized,
    canonical_name: fact.name,
    region: fact.region,
    rating: fact.rating,
    view_count: fact.viewCount,
    best_legend_name_key: fact.bestLegendNameKey,
    clan_xp: null,
    member_count: null,
  }))
}

export async function replacePlayer(
  sql: Queryable,
  generationId: string,
  fact: PlayerDiscoveryFact | null,
  brawlhallaId: number,
) {
  await sql`
    DELETE FROM discovery.terms
    WHERE entity_kind = 'player' AND generation_id = ${generationId} AND entity_id = ${brawlhallaId}
  `

  if (!fact) {
    return
  }

  const rows = playerTermRows(generationId, fact)

  if (rows.length > 0) {
    await sql`INSERT INTO discovery.terms ${sql(rows)}`
  }
}

export async function insertPlayerTerms(
  sql: Queryable,
  generationId: string,
  stream: ProjectionSnapshotStream<PlayerDiscoveryFact>,
): Promise<void> {
  const rows: TermRow[] = []

  for await (const fact of stream.facts()) {
    for (const row of playerTermRows(generationId, fact)) {
      rows.push(row)
      if (rows.length === termInsertBatchSize) {
        await sql`INSERT INTO discovery.terms ${sql(rows)}`
        rows.length = 0
      }
    }
  }

  if (rows.length > 0) {
    await sql`INSERT INTO discovery.terms ${sql(rows)}`
  }
}

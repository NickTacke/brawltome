import type { Sql } from '@brawltome/foundation'
import type { PlayerSearchHit, PlayerSearchTerm } from '../domain/model'
import { brawlhallaIdFrom, normalizeDiscoveryTerm } from '../domain/model'

type PlayerHitRow = {
  entity_id: number
  canonical_name: string
  region: string | null
  rating: number | null
  view_count: number
  best_legend_name_key: string | null
}

const largestPlayerCount = 40

function playerHit(row: PlayerHitRow, matchedAlias: string | null): PlayerSearchHit {
  return {
    brawlhallaId: row.entity_id,
    name: row.canonical_name,
    region: row.region,
    rating: row.rating,
    viewCount: row.view_count,
    bestLegendNameKey: row.best_legend_name_key,
    matchedAlias,
  }
}

async function findPlayerById(client: Sql, brawlhallaId: number): Promise<PlayerSearchHit | null> {
  const [row] = await client<PlayerHitRow[]>`
    SELECT term.entity_id, term.canonical_name, term.region, term.rating, term.view_count, term.best_legend_name_key
    FROM discovery.terms term
    JOIN discovery.generations generation
      ON generation.entity_kind = term.entity_kind
     AND generation.generation_id = term.generation_id AND generation.active
    WHERE term.entity_kind = 'player' AND term.entity_id = ${brawlhallaId}
    LIMIT 1
  `

  return row ? playerHit(row, null) : null
}

// the player whose brawlhalla id was typed, then the players whose name fits
export async function searchPlayers(client: Sql, rawQuery: string): Promise<PlayerSearchHit[]> {
  const brawlhallaId = brawlhallaIdFrom(rawQuery)

  if (brawlhallaId === null) {
    return searchPlayersByName(client, rawQuery)
  }

  const [namedPlayers, playerWithId] = await Promise.all([
    searchPlayersByName(client, rawQuery),
    findPlayerById(client, brawlhallaId),
  ])

  if (!playerWithId) {
    return namedPlayers
  }

  const otherPlayers = namedPlayers.filter((player) => player.brawlhallaId !== brawlhallaId)

  return [playerWithId, ...otherPlayers].slice(0, largestPlayerCount)
}

async function searchPlayersByName(client: Sql, rawQuery: string): Promise<PlayerSearchHit[]> {
  const query = normalizeDiscoveryTerm(rawQuery)

  if ([...query].length < 2) {
    return []
  }

  const upperBound = `${query}\u{10ffff}`

  const rows = await client<Array<PlayerHitRow & { term_kind: PlayerSearchTerm['kind']; display_term: string }>>`
    WITH candidates AS (
      SELECT term.*,
             term.normalized_term = ${query} COLLATE "C" AND term.term_kind <> 'word' AS exact_match,
             CASE WHEN term.term_kind = 'word' THEN 1 ELSE 0 END AS word_rank,
             CASE WHEN term.term_kind = 'alias' THEN 1 ELSE 0 END AS alias_rank,
             CASE term.term_kind WHEN 'canonical' THEN 0 WHEN 'segment' THEN 1 WHEN 'alias' THEN 2 ELSE 3 END
               AS stable_term_rank
      FROM discovery.terms term
      JOIN discovery.generations generation
        ON generation.entity_kind = term.entity_kind
       AND generation.generation_id = term.generation_id AND generation.active
      WHERE term.entity_kind = 'player'
        AND term.normalized_term >= ${query} COLLATE "C"
        AND term.normalized_term < ${upperBound} COLLATE "C"
    ), winners AS (
      SELECT DISTINCT ON (entity_id) *
      FROM candidates
      -- A current name that matches wins over an old one, even an exact old one, so that player ranks by their name.
      ORDER BY entity_id, alias_rank, exact_match DESC, word_rank, stable_term_rank,
               normalized_term, display_term
    )
    SELECT entity_id, canonical_name, region, rating, view_count,
           best_legend_name_key, term_kind, display_term
    FROM winners
    -- Old names rank below every current name, so the limit can't drop one. Within those, a word inside a name ranks
    -- below every full name match.
    ORDER BY alias_rank, exact_match DESC, word_rank, (rating IS NULL),
             (best_legend_name_key IS NULL), rating DESC NULLS LAST, view_count DESC, entity_id
    LIMIT ${largestPlayerCount}
  `

  return rows.map((row) => playerHit(row, row.term_kind === 'alias' ? row.display_term : null))
}

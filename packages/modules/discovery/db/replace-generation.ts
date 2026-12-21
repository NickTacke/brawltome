import type { Queryable } from '@brawltome/foundation'
import type { ReconciliationSnapshot } from '../domain/reconciliation-terms'
import { insertClanTerms } from './clan-terms'
import { insertPlayerTerms } from './player-terms'

export async function replaceGenerationFromStream(sql: Queryable, snapshot: ReconciliationSnapshot): Promise<void> {
  const { owner } = snapshot

  const [generation] = await sql<Array<{ generation_id: string }>>`
    INSERT INTO discovery.generations (entity_kind, source_version)
    VALUES (${owner}, ${snapshot.stream.sourceVersion}) RETURNING generation_id
  `

  if (snapshot.owner === 'player') {
    await insertPlayerTerms(sql, generation.generation_id, snapshot.stream)
  } else {
    await insertClanTerms(sql, generation.generation_id, snapshot.stream)
  }

  await sql`UPDATE discovery.generations SET active = false WHERE entity_kind = ${owner} AND active`

  await sql`
    UPDATE discovery.generations SET active = true
    WHERE entity_kind = ${owner} AND generation_id = ${generation.generation_id}
  `

  await sql`DELETE FROM discovery.generations WHERE entity_kind = ${owner} AND NOT active`
}

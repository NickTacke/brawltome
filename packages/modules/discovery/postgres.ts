import type { Database, Queryable } from '@brawltome/foundation'
import type {
  ClanDiscoveryFact,
  ClanProjectionEvent,
  ClanProjectionSnapshot,
  ClanProjectionSource,
  ClanSearchHit,
  DiscoveryQueries,
  PlayerDiscoveryFact,
  PlayerProjectionEvent,
  PlayerProjectionSnapshot,
  PlayerProjectionSource,
  PlayerSearchHit,
  PlayerSearchTerm,
  ProjectionOwner,
  ProjectionSnapshot,
  ProjectionSnapshotStream,
  ReconciliationDifference,
  ReconciliationResult,
} from './model'
import { normalizeDiscoveryTerm, playerSearchTerms } from './model'
import type { ReconciliationSnapshot } from './reconciliation-terms'
import { compareProjection, maxPersistedReconciliationDifferences } from './reconciliation-terms'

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

class StaleProjectionSnapshotError extends Error {}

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

async function replacePlayer(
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

async function replaceClan(sql: Queryable, generationId: string, fact: ClanDiscoveryFact | null, clanId: number) {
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

async function insertPlayerTerms(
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

async function insertClanTerms(
  sql: Queryable,
  generationId: string,
  stream: ProjectionSnapshotStream<ClanDiscoveryFact>,
): Promise<void> {
  for await (const clan of stream.facts()) {
    await replaceClan(sql, generationId, clan, clan.clanId)
  }
}

async function replaceGenerationFromStream(sql: Queryable, snapshot: ReconciliationSnapshot): Promise<void> {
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

function eagerStream<Fact>(
  snapshot: ProjectionSnapshot<Fact>,
  compare: (left: Fact, right: Fact) => number,
): ProjectionSnapshotStream<Fact> {
  const facts = [...snapshot.facts].sort(compare)

  return {
    sourceVersion: snapshot.sourceVersion,
    pendingEventCount: snapshot.pendingEventCount ?? 0,
    oldestPendingAt: snapshot.oldestPendingAt ?? null,
    async *facts() {
      for (const fact of facts) {
        yield fact
      }
    },
  }
}

function eagerPlayerSnapshot(snapshot: PlayerProjectionSnapshot): ReconciliationSnapshot {
  return { owner: 'player', stream: eagerStream(snapshot, (left, right) => left.brawlhallaId - right.brawlhallaId) }
}

function eagerClanSnapshot(snapshot: ClanProjectionSnapshot): ReconciliationSnapshot {
  return { owner: 'clan', stream: eagerStream(snapshot, (left, right) => left.clanId - right.clanId) }
}

type OwnedSource = { owner: 'player'; source: PlayerProjectionSource } | { owner: 'clan'; source: ClanProjectionSource }

async function readEagerSnapshot(owned: OwnedSource): Promise<ReconciliationSnapshot> {
  if (owned.owner === 'player') {
    return eagerPlayerSnapshot(await owned.source.snapshot())
  }

  return eagerClanSnapshot(await owned.source.snapshot())
}

// one event, ready to apply to the active generation whichever owner it belongs to
type ProjectionChange = {
  eventId: string
  sourceVersion: number
  replace: (sql: Queryable, generationId: string) => Promise<void>
}

function playerChanges(events: PlayerProjectionEvent[]): ProjectionChange[] {
  return events.map((event) => ({
    eventId: event.eventId,
    sourceVersion: event.sourceVersion,
    replace: (sql, generationId) => replacePlayer(sql, generationId, event.fact, event.brawlhallaId),
  }))
}

function clanChanges(events: ClanProjectionEvent[]): ProjectionChange[] {
  return events.map((event) => ({
    eventId: event.eventId,
    sourceVersion: event.sourceVersion,
    replace: (sql, generationId) => replaceClan(sql, generationId, event.fact, event.clanId),
  }))
}

async function readPendingChanges(owned: OwnedSource, limit: number): Promise<ProjectionChange[]> {
  if (owned.owner === 'player') {
    return playerChanges(await owned.source.pendingEvents(limit))
  }

  return clanChanges(await owned.source.pendingEvents(limit))
}

async function existingReconciliation(sql: Queryable, operationId: string): Promise<ReconciliationResult | null> {
  const [run] = await sql<
    Array<{
      run_id: string
      entity_kind: ProjectionOwner
      observed_source_version: string | number
      pending_event_count: number
      oldest_pending_at: Date | null
      expected_hash: string
      projected_hash_before: string
      projected_hash_after: string
      exact_before: boolean
      exact_after: boolean
      repaired: boolean
      difference_count: number
      difference_details_truncated: boolean
    }>
  >`
    SELECT run_id, entity_kind, observed_source_version, pending_event_count, oldest_pending_at,
           expected_hash, projected_hash_before, projected_hash_after,
           exact_before, exact_after, repaired, difference_count, difference_details_truncated
    FROM discovery.reconciliation_runs WHERE operation_id = ${operationId}::uuid
  `

  if (!run) {
    return null
  }

  const differences = await sql<Array<{ entity_id: number; difference_kind: ReconciliationDifference['kind'] }>>`
    SELECT entity_id, difference_kind FROM discovery.reconciliation_differences
    WHERE run_id = ${run.run_id} ORDER BY entity_id
  `

  return {
    runId: run.run_id,
    owner: run.entity_kind,
    observedSourceVersion: Number(run.observed_source_version),
    pendingEventCount: run.pending_event_count,
    oldestPendingAt: run.oldest_pending_at,
    expectedHash: run.expected_hash,
    projectedHashBefore: run.projected_hash_before,
    projectedHashAfter: run.projected_hash_after,
    exactBefore: run.exact_before,
    exactAfter: run.exact_after,
    repaired: run.repaired,
    differenceCount: run.difference_count,
    differenceDetailsTruncated: run.difference_details_truncated,
    differences: differences.map((difference) => ({
      entityId: difference.entity_id,
      kind: difference.difference_kind,
    })),
  }
}

export function createPostgresDiscovery(database: Database): DiscoveryQueries & {
  applyPlayerEvents(
    events: PlayerProjectionEvent[],
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number }>
  applyClanEvents(
    events: ClanProjectionEvent[],
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number }>
  deliverPendingPlayers(
    source: PlayerProjectionSource,
    limit: number,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number; eventIds: string[] }>
  deliverPendingClans(
    source: ClanProjectionSource,
    limit: number,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number; eventIds: string[] }>
  rebuildPlayers(snapshot: PlayerProjectionSnapshot): Promise<void>
  rebuildClans(snapshot: ClanProjectionSnapshot): Promise<void>
  rebuildPlayersFrom(source: PlayerProjectionSource): Promise<void>
  rebuildClansFrom(source: ClanProjectionSource): Promise<void>
  reconcilePlayers(
    source: PlayerProjectionSource,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<ReconciliationResult>
  reconcileClans(
    source: ClanProjectionSource,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<ReconciliationResult>
  reconciliationDue(owner: ProjectionOwner, intervalMs: number): Promise<boolean>
  reconciliationEffectApplied(operationId: string): Promise<boolean>
  projectionEffectState(owner: ProjectionOwner, operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
  playerProjectionEffectState(operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
  clanProjectionEffectState(operationId: string): Promise<'none' | 'applied' | 'acknowledged'>
} {
  const client = database.sql

  async function searchPlayers(rawQuery: string): Promise<PlayerSearchHit[]> {
    const query = normalizeDiscoveryTerm(rawQuery)

    if ([...query].length < 2) {
      return []
    }

    const upperBound = `${query}\u{10ffff}`

    const rows = await client<
      Array<{
        entity_id: number
        canonical_name: string
        region: string | null
        rating: number | null
        view_count: number
        best_legend_name_key: string | null
        term_kind: PlayerSearchTerm['kind']
        display_term: string
      }>
    >`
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
      LIMIT 40
    `

    return rows.map((row) => ({
      brawlhallaId: row.entity_id,
      name: row.canonical_name,
      region: row.region,
      rating: row.rating,
      viewCount: row.view_count,
      bestLegendNameKey: row.best_legend_name_key,
      matchedAlias: row.term_kind === 'alias' ? row.display_term : null,
    }))
  }

  async function searchClans(rawQuery: string): Promise<ClanSearchHit[]> {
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

  async function applyEvents(
    owner: ProjectionOwner,
    changes: ProjectionChange[],
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<{ appliedEvents: number }> {
    if (changes.length === 0 && !operationId) {
      return { appliedEvents: 0 }
    }

    return client.begin(async (sql) => {
      if (operationId) {
        await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery-effect:${operationId}`}, 200))`
        if (authorizeEffect && !(await authorizeEffect())) {
          throw new Error('Discovery effect lease is no longer active')
        }
      }

      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery:${owner}`}, 200))`

      const [generation] = await sql<Array<{ generation_id: string; source_version: string | number }>>`
        SELECT generation_id, source_version
        FROM discovery.generations WHERE entity_kind = ${owner} AND active FOR UPDATE
      `

      const insertedReceipts = await sql<Array<{ event_id: string }>>`
        INSERT INTO discovery.event_receipts (entity_kind, event_id)
        SELECT ${owner}, event_id
        FROM unnest(${changes.map(({ eventId }) => eventId)}::uuid[]) AS receipt(event_id)
        ON CONFLICT DO NOTHING
        RETURNING event_id
      `

      const insertedEventIds = new Set(insertedReceipts.map(({ event_id }) => event_id))
      const snapshotVersion = Number(generation.source_version)
      const processedEventIds = new Set<string>()
      let projectedVersion = snapshotVersion

      for (const change of changes) {
        if (!insertedEventIds.has(change.eventId) || processedEventIds.has(change.eventId)) {
          continue
        }

        processedEventIds.add(change.eventId)
        // Events carry the source version their fact was read at. A bulk write enqueues many events under one version
        // and delivery splits them into batches, so an event at the version the generation already reached still holds
        // a current fact; only strictly older facts are stale.
        if (change.sourceVersion >= snapshotVersion && change.sourceVersion >= projectedVersion) {
          await change.replace(sql, generation.generation_id)

          projectedVersion = change.sourceVersion
        }
      }

      const appliedEvents = insertedReceipts.length

      await sql`
        UPDATE discovery.generations
        SET source_version = GREATEST(source_version, ${projectedVersion})
        WHERE entity_kind = ${owner} AND generation_id = ${generation.generation_id}
      `

      if (operationId) {
        await sql`
          INSERT INTO discovery.projection_effects (operation_id, entity_kind, source_version)
          VALUES (${operationId}::uuid, ${owner}, ${projectedVersion})
          ON CONFLICT DO NOTHING
        `
      }

      return { appliedEvents }
    })
  }

  async function deliver(
    owned: OwnedSource,
    limit: number,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ) {
    const { owner } = owned
    const changes = await readPendingChanges(owned, limit)
    const result = await applyEvents(owner, changes, operationId, authorizeEffect)
    const eventIds = changes.map(({ eventId }) => eventId)

    await owned.source.acknowledgeEvents(eventIds)
    if (operationId) {
      await client`
        UPDATE discovery.projection_effects
        SET acknowledged_at = COALESCE(acknowledged_at, clock_timestamp())
        WHERE operation_id = ${operationId}::uuid AND entity_kind = ${owner}
      `
    }

    return { ...result, eventIds }
  }

  async function rebuild(snapshot: ReconciliationSnapshot): Promise<void> {
    const { owner } = snapshot

    await client.begin(async (sql) => {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery:${owner}`}, 200))`

      const [active] = await sql<Array<{ source_version: string | number }>>`
        SELECT source_version
        FROM discovery.generations WHERE entity_kind = ${owner} AND active FOR UPDATE
      `

      if (Number(active.source_version) > snapshot.stream.sourceVersion) {
        throw new StaleProjectionSnapshotError()
      }

      await replaceGenerationFromStream(sql, snapshot)
    })
  }

  async function rebuildFrom(owned: OwnedSource) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await rebuild(await readEagerSnapshot(owned))

        return
      } catch (error) {
        if (!(error instanceof StaleProjectionSnapshotError) || attempt === 2) {
          throw error
        }
      }
    }
  }

  async function reconcile(
    owned: OwnedSource,
    operationId?: string,
    authorizeEffect?: () => Promise<boolean>,
  ): Promise<ReconciliationResult> {
    const { owner } = owned

    if (operationId) {
      const existing = await existingReconciliation(client, operationId)

      if (existing) {
        return existing
      }
    }

    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const reconcileSnapshot = async (snapshot: ReconciliationSnapshot, streamed: boolean) => {
          const observedSourceVersion = snapshot.stream.sourceVersion
          const pendingEventCount = snapshot.stream.pendingEventCount
          const oldestPendingAt = snapshot.stream.oldestPendingAt

          return client.begin(async (sql) => {
            if (operationId) {
              await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery-effect:${operationId}`}, 200))`
              if (authorizeEffect && !(await authorizeEffect())) {
                throw new Error('Discovery effect lease is no longer active')
              }
            }

            await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`discovery:${owner}`}, 200))`
            if (operationId) {
              const existing = await existingReconciliation(sql, operationId)

              if (existing) {
                return existing
              }
            }

            const [active] = await sql<Array<{ generation_id: string; source_version: string | number }>>`
              SELECT generation_id, source_version FROM discovery.generations
              WHERE entity_kind = ${owner} AND active FOR UPDATE
            `

            if (Number(active.source_version) > observedSourceVersion) {
              throw new StaleProjectionSnapshotError()
            }

            const differences = await compareProjection(sql, snapshot)
            const sourceFactCount = differences.sourceFactCount
            const exactBefore = differences.differenceCount === 0
            const expectedHash = differences.expectedHash
            const projectedHashBefore = differences.projectedHash
            const projectedBeforeCount = differences.projectedCount
            let projectedHashAfter = projectedHashBefore
            let projectedAfterCount = projectedBeforeCount

            if (!exactBefore) {
              const repairSnapshot = streamed ? snapshot : await readEagerSnapshot(owned)

              if (repairSnapshot.stream.sourceVersion !== observedSourceVersion) {
                throw new StaleProjectionSnapshotError()
              }

              await replaceGenerationFromStream(sql, repairSnapshot)
              const repaired = await compareProjection(sql, repairSnapshot)

              if (repaired.differenceCount > 0) {
                throw new Error('Discovery reconciliation repair did not converge exactly')
              }

              projectedHashAfter = repaired.projectedHash
              projectedAfterCount = repaired.projectedCount
            }

            const [run] = await sql<Array<{ run_id: string }>>`
              INSERT INTO discovery.reconciliation_runs
                (operation_id, entity_kind, observed_source_version,
                 projected_version_before, projected_version_after,
                 source_fact_count, projected_fact_count_before, projected_fact_count_after,
                 pending_event_count, oldest_pending_at,
                 expected_hash, projected_hash_before, projected_hash_after,
                 exact_before, exact_after, repaired, difference_count, difference_details_truncated)
              VALUES
                (${operationId ?? null}::uuid, ${owner}, ${observedSourceVersion},
                 ${Number(active.source_version)}, ${exactBefore ? Number(active.source_version) : observedSourceVersion},
                 ${sourceFactCount}, ${projectedBeforeCount}, ${projectedAfterCount},
                 ${pendingEventCount}, ${oldestPendingAt},
                 ${expectedHash}, ${projectedHashBefore}, ${projectedHashAfter},
                 ${exactBefore}, ${true}, ${!exactBefore}, ${differences.differenceCount},
                 ${differences.differenceCount > maxPersistedReconciliationDifferences})
              RETURNING run_id
            `

            for (const difference of differences.details) {
              await sql`
                INSERT INTO discovery.reconciliation_differences
                  (run_id, entity_id, difference_kind, expected_fact, projected_fact)
                VALUES
                  (${run.run_id}, ${difference.entityId}, ${difference.kind},
                   ${difference.expected ? sql.json(difference.expected) : null},
                   ${difference.projected ? sql.json(difference.projected) : null})
              `
            }

            return {
              runId: run.run_id,
              owner,
              observedSourceVersion,
              pendingEventCount,
              oldestPendingAt,
              expectedHash,
              projectedHashBefore,
              projectedHashAfter,
              exactBefore,
              exactAfter: true,
              repaired: !exactBefore,
              differenceCount: differences.differenceCount,
              differenceDetailsTruncated: differences.differenceCount > maxPersistedReconciliationDifferences,
              differences: differences.details.map(({ entityId, kind }) => ({ entityId, kind })),
            }
          })
        }

        if (owned.owner === 'player' && owned.source.withSnapshot) {
          return await owned.source.withSnapshot((stream) => reconcileSnapshot({ owner: 'player', stream }, true))
        }

        return await reconcileSnapshot(await readEagerSnapshot(owned), false)
      } catch (error) {
        if (!(error instanceof StaleProjectionSnapshotError) || attempt === 2) {
          throw error
        }
      }
    }

    throw new Error('Discovery reconciliation exhausted retries')
  }

  async function reconciliationDue(owner: ProjectionOwner, intervalMs: number): Promise<boolean> {
    if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
      throw new Error('Discovery reconciliation interval must be a positive safe integer')
    }

    const [result] = await client<Array<{ due: boolean }>>`
      SELECT NOT EXISTS (
        SELECT 1 FROM discovery.reconciliation_runs
        WHERE entity_kind = ${owner}
          AND completed_at > clock_timestamp() - (${intervalMs} * interval '1 millisecond')
      ) AS due
    `

    return result.due
  }

  async function reconciliationEffectApplied(operationId: string): Promise<boolean> {
    const [result] = await client<Array<{ applied: boolean }>>`
      SELECT EXISTS (
        SELECT 1 FROM discovery.reconciliation_runs WHERE operation_id = ${operationId}::uuid
      ) AS applied
    `

    return result.applied
  }

  async function projectionEffectState(owner: ProjectionOwner, operationId: string) {
    const [effect] = await client<Array<{ acknowledged_at: Date | null }>>`
      SELECT acknowledged_at
      FROM discovery.projection_effects
      WHERE operation_id = ${operationId}::uuid AND entity_kind = ${owner}
    `

    if (!effect) {
      return 'none' as const
    }

    return effect.acknowledged_at ? ('acknowledged' as const) : ('applied' as const)
  }

  return {
    async search(rawQuery) {
      const query = normalizeDiscoveryTerm(rawQuery)

      if ([...query].length < 2) {
        return { players: [], clans: [] }
      }

      const [players, clans] = await Promise.all([searchPlayers(query), searchClans(query)])

      return { players, clans }
    },
    applyPlayerEvents: (events, operationId, authorizeEffect) =>
      applyEvents('player', playerChanges(events), operationId, authorizeEffect),
    applyClanEvents: (events, operationId, authorizeEffect) =>
      applyEvents('clan', clanChanges(events), operationId, authorizeEffect),
    deliverPendingPlayers: (source, limit, operationId, authorizeEffect) =>
      deliver({ owner: 'player', source }, limit, operationId, authorizeEffect),
    deliverPendingClans: (source, limit, operationId, authorizeEffect) =>
      deliver({ owner: 'clan', source }, limit, operationId, authorizeEffect),
    rebuildPlayers: (snapshot) => rebuild(eagerPlayerSnapshot(snapshot)),
    rebuildClans: (snapshot) => rebuild(eagerClanSnapshot(snapshot)),
    rebuildPlayersFrom: (source) => rebuildFrom({ owner: 'player', source }),
    rebuildClansFrom: (source) => rebuildFrom({ owner: 'clan', source }),
    reconcilePlayers: (source, operationId, authorizeEffect) =>
      reconcile({ owner: 'player', source }, operationId, authorizeEffect),
    reconcileClans: (source, operationId, authorizeEffect) =>
      reconcile({ owner: 'clan', source }, operationId, authorizeEffect),
    reconciliationDue,
    reconciliationEffectApplied,
    projectionEffectState,
    playerProjectionEffectState: (operationId) => projectionEffectState('player', operationId),
    clanProjectionEffectState: (operationId) => projectionEffectState('clan', operationId),
  }
}

export type PostgresDiscovery = ReturnType<typeof createPostgresDiscovery>

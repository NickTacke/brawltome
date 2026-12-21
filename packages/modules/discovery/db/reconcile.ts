import type { Sql } from '@brawltome/foundation'
import type { ReconciliationResult } from '../domain/model'
import type { ReconciliationSnapshot } from '../domain/reconciliation-terms'
import { maxPersistedReconciliationDifferences } from '../domain/reconciliation-terms'
import { compareProjection } from './compare-projection'
import { existingReconciliation } from './existing-reconciliation'
import type { OwnedSource } from './projection-source'
import { readEagerSnapshot } from './projection-source'
import { replaceGenerationFromStream } from './replace-generation'
import { StaleProjectionSnapshotError } from './stale-projection-snapshot'

export async function reconcile(
  client: Sql,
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

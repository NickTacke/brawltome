import type { Database } from '@brawltome/foundation'
import type { Lease, Transaction } from '@brawltome/queue'
import { acquireActiveLease } from '@brawltome/queue'
import type { TestJobPayload } from '@brawltome/queue/testing'
import { sql as sqlFragment } from 'drizzle-orm'

// a queue-only test database keeps this table in the queue's schema; only accounts' migration moves it

// writes the proof effect under the lease fence, the way accounts writes its own
export async function commitTestProofEffect(database: Database, lease: Lease<unknown>) {
  const payload = lease.payload as TestJobPayload

  return database.sql.begin(async (sql) => {
    const isLeaseHeld = await acquireActiveLease(sql, lease)

    if (!isLeaseHeld) {
      return 'lease-lost' as const
    }

    const inserted = await sql<Array<{ operation_key: string }>>`
      INSERT INTO queue.proof_effects (operation_key, operation_id, lease_token, effect_value)
      VALUES (${lease.operationKey}, ${lease.effectOperationId}, ${lease.leaseToken}, ${sql.json(payload)})
      ON CONFLICT (operation_key) DO NOTHING
      RETURNING operation_key
    `

    return inserted[0] ? ('applied' as const) : ('already-applied' as const)
  })
}

type TestProofEffectRow = { operationKey: string; effectValue: TestJobPayload; createdAt: string }

export async function readTestProofEffects(
  transaction: Transaction,
  effectOperationId: string,
): Promise<TestProofEffectRow[]> {
  const rows = await transaction.execute<{
    operation_key: string
    effect_value: { value: string }
    created_at: Date
  }>(sqlFragment`
    SELECT operation_key, effect_value, created_at FROM queue.proof_effects
    WHERE operation_id = ${effectOperationId}
    ORDER BY created_at
  `)

  return rows.map((effect) => ({
    operationKey: effect.operation_key,
    effectValue: effect.effect_value,
    createdAt: effect.created_at.toISOString(),
  }))
}

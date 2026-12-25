import type { Database, Queryable, Transaction } from '@brawltome/foundation'
import { jsonb } from '@brawltome/foundation'
import type { EffectState, Lease } from '@brawltome/queue'
import { acquireActiveLease } from '@brawltome/queue'
import { asc, eq, sql as sqlFragment } from 'drizzle-orm'
import { bigint, pgSchema, text, timestamp, uuid } from 'drizzle-orm/pg-core'
import type { ProofEffectPayload } from '../jobs/primary-player-verification-contract'

const accountsSchema = pgSchema('accounts')

const clockTimestamp = sqlFragment`clock_timestamp()`

export const proofEffects = accountsSchema.table('proof_effects', {
  operationKey: text('operation_key').primaryKey(),
  operationId: uuid('operation_id').notNull().unique(),
  leaseToken: bigint('lease_token', { mode: 'number' }).notNull(),
  effectValue: jsonb<ProofEffectPayload>('effect_value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(clockTimestamp),
})

type EffectLookup = { effectOperationId: string }

type ProofEffectRow = { operationKey: string; effectValue: ProofEffectPayload; createdAt: string }

type ProofEffectWrite = Pick<Lease<ProofEffectPayload>, 'operationKey' | 'effectOperationId' | 'leaseToken' | 'payload'>

type ProofEffectWriteResult = 'applied' | 'already-applied' | 'effect-conflict'

export type ProofEffectCommitResult = ProofEffectWriteResult | 'lease-lost'

export async function proofEffectState(sql: Queryable, lease: EffectLookup): Promise<EffectState> {
  const [effect] = await sql<Array<{ operation_id: string }>>`
    SELECT operation_id FROM accounts.proof_effects
    WHERE operation_id = ${lease.effectOperationId}
  `

  return effect ? 'acknowledged' : 'none'
}

export async function readProofEffects(transaction: Transaction, effectOperationId: string): Promise<ProofEffectRow[]> {
  const rows = await transaction
    .select()
    .from(proofEffects)
    .where(eq(proofEffects.operationId, effectOperationId))
    .orderBy(asc(proofEffects.createdAt))

  return rows.map((effect) => ({
    operationKey: effect.operationKey,
    effectValue: effect.effectValue,
    createdAt: effect.createdAt.toISOString(),
  }))
}

async function writeProofEffect(sql: Queryable, effect: ProofEffectWrite): Promise<ProofEffectWriteResult> {
  const inserted = await sql<Array<{ operation_key: string }>>`
    INSERT INTO accounts.proof_effects (operation_key, operation_id, lease_token, effect_value)
    VALUES (${effect.operationKey}, ${effect.effectOperationId}, ${effect.leaseToken}, ${sql.json(effect.payload)})
    ON CONFLICT (operation_key) DO NOTHING
    RETURNING operation_key
  `

  if (inserted[0]) {
    return 'applied'
  }

  const [existing] = await sql<Array<{ operation_id: string; matches_payload: boolean }>>`
    SELECT operation_id, effect_value = ${sql.json(effect.payload)}::jsonb AS matches_payload
    FROM accounts.proof_effects
    WHERE operation_key = ${effect.operationKey}
  `

  return existing?.operation_id === effect.effectOperationId && existing.matches_payload
    ? 'already-applied'
    : 'effect-conflict'
}

// the fence locks the operation row in this transaction, so a worker whose lease ran out writes nothing. while one
// lease holds the row, its kind, key, effect id and payload can't change, so the lease's copies of them are current
export async function commitProofEffect(
  database: Database,
  lease: Lease<ProofEffectPayload>,
): Promise<ProofEffectCommitResult> {
  return database.sql.begin(async (sql) => {
    const isLeaseHeld = await acquireActiveLease(sql, lease)

    if (!isLeaseHeld) {
      return 'lease-lost' as const
    }

    return writeProofEffect(sql, lease)
  })
}

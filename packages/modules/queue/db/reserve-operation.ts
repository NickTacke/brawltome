import { randomUUID } from 'node:crypto'
import type { Database } from '@brawltome/foundation'
import { and, eq, lte, sql } from 'drizzle-orm'
import type { JobContract } from '../jobs/job-definition'
import { assertValidJobInput } from '../jobs/job-input'
import type { OperationProvenance, ReserveInteractiveRefreshResult, WorkClass } from '../model'
import { readActiveOperation } from './find-operations'
import { deadLetterReservation, reservationExpiredFailure } from './reservation-failure'
import { operations } from './tables'
import type { Transaction } from './transaction'

export type ReserveForAdmissionInput<Payload> = {
  job: JobContract<Payload>
  dedupeKey: string
  operationKey: string
  // when present the operation holds this resource, and any active operation on it blocks the reservation
  resourceKey?: string
  workClass: WorkClass
  payload: Payload
  provenance: OperationProvenance
  maxAttempts: number
  reservationTtlSeconds: number
}

export async function reserveForAdmission<Payload>(
  database: Database,
  input: ReserveForAdmissionInput<Payload>,
): Promise<ReserveInteractiveRefreshResult> {
  assertValidJobInput(input.job, input.workClass, input.payload)

  for (;;) {
    const result = await database.db.transaction(async (transaction) => {
      await expireOverdueReservations(transaction, input)

      return insertReservation(transaction, input)
    })

    // the holder finished between the failed insert and the lookup, so try the insert again
    if (result) {
      return result
    }
  }
}

async function expireOverdueReservations<Payload>(
  transaction: Transaction,
  input: ReserveForAdmissionInput<Payload>,
): Promise<void> {
  await transaction
    .update(operations)
    .set(deadLetterReservation(reservationExpiredFailure))
    .where(
      and(
        eq(operations.kind, input.job.kind),
        eq(operations.dedupeKey, input.dedupeKey),
        eq(operations.status, 'awaiting_admission'),
        lte(operations.reservationExpiresAt, sql`clock_timestamp()`),
      ),
    )
}

// an operation with a resource conflicts with any unique index, including the one allowing one active operation per
// resource; one without conflicts only on its dedupe key
function conflictTarget<Payload>(input: ReserveForAdmissionInput<Payload>) {
  if (input.resourceKey !== undefined) {
    return undefined
  }

  return {
    target: [operations.kind, operations.dedupeKey],
    where: sql`status IN ('awaiting_admission', 'pending', 'leased')`,
  }
}

async function insertReservation<Payload>(
  transaction: Transaction,
  input: ReserveForAdmissionInput<Payload>,
): Promise<ReserveInteractiveRefreshResult | null> {
  const operationId = randomUUID()
  const reservationToken = randomUUID()

  const [inserted] = await transaction
    .insert(operations)
    .values({
      id: operationId,
      effectOperationId: operationId,
      kind: input.job.kind,
      dedupeKey: input.dedupeKey,
      operationKey: input.operationKey,
      resourceKey: input.resourceKey,
      workClass: input.workClass,
      payload: input.payload,
      provenance: input.provenance,
      status: 'awaiting_admission',
      maxAttempts: input.maxAttempts,
      reservationToken,
      reservationExpiresAt: sql`clock_timestamp() + (${input.reservationTtlSeconds} * interval '1 second')`,
    })
    .onConflictDoNothing(conflictTarget(input))
    .returning({ id: operations.id })

  if (inserted) {
    return { outcome: 'reserved', operationId, reservationToken }
  }

  const active = await readActiveOperation(transaction, {
    kind: input.job.kind,
    dedupeKey: input.dedupeKey,
    resourceKey: input.resourceKey,
  })

  return active ? { outcome: 'already-active', operationId: active.operationId } : null
}

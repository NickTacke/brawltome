import type { JobContract } from '../jobs/job-definition'
import type { DeadLetterReason, OperationsTelemetrySnapshot, WorkClass } from '../model'
import { workClasses } from '../model'

export type TelemetryReadings = {
  observedAt: Date
  oldestPending: Array<{ workClass: WorkClass; ageMs: number }>
  deadLetters: Array<{ workClass: WorkClass; kind: string; reason: DeadLetterReason; cohort: string; count: number }>
  scheduleLateness: Array<{ kind: string; latenessMs: number }>
}

export type TelemetryContract = Pick<
  JobContract<unknown>,
  'kind' | 'workClasses' | 'reservesAdmission' | 'scheduled' | 'cohorts'
>

export function cohortOf(payload: unknown, contract: Pick<JobContract<unknown>, 'cohorts'>): string {
  if (typeof payload !== 'object' || payload === null || !('cohort' in payload)) {
    return 'none'
  }

  const cohort = contract.cohorts?.find((known) => known === payload.cohort)

  return cohort ?? 'none'
}

// a kind has no rows outside its work classes, so there its cohorts would only add series that stay zero
function cohortsOf(workClass: WorkClass, contract: TelemetryContract): readonly string[] {
  if (contract.cohorts === undefined || !contract.workClasses.includes(workClass)) {
    return ['none']
  }

  return ['none', ...contract.cohorts]
}

function seriesKey(workClass: WorkClass, kind: string, reason: DeadLetterReason, cohort: string): string {
  return `${workClass}:${kind}:${reason}:${cohort}`
}

function countsBySeries(readings: TelemetryReadings, contracts: readonly TelemetryContract[]): Map<string, number> {
  const contractsByKind = new Map(contracts.map((contract) => [contract.kind, contract]))
  const counts = new Map<string, number>()

  for (const row of readings.deadLetters) {
    const contract = contractsByKind.get(row.kind)

    if (contract === undefined) {
      continue
    }

    const cohort = cohortOf({ cohort: row.cohort }, contract)
    const key = seriesKey(row.workClass, row.kind, row.reason, cohort)

    counts.set(key, (counts.get(key) ?? 0) + row.count)
  }

  return counts
}

function deadLetterSeries(
  readings: TelemetryReadings,
  contracts: readonly TelemetryContract[],
): OperationsTelemetrySnapshot['deadLetters'] {
  const counts = countsBySeries(readings, contracts)

  // execution series are always present so rate-based alerts see a zero baseline; admission series stay sparse
  // outside the kinds that reserve admission to keep the gauge under the per-metric series bound, and only visitors,
  // outside any cohort, are ever rejected at admission
  return workClasses.flatMap((workClass) =>
    contracts.flatMap((contract) => {
      const { kind, reservesAdmission } = contract

      const executions = cohortsOf(workClass, contract).map((cohort) => ({
        workClass,
        kind,
        reason: 'execution' as const,
        cohort,
        count: counts.get(seriesKey(workClass, kind, 'execution', cohort)) ?? 0,
      }))

      const admissionRejected = counts.get(seriesKey(workClass, kind, 'admission_rejected', 'none'))
      const isAdmissionSeriesKept = reservesAdmission === true || admissionRejected !== undefined

      if (!isAdmissionSeriesKept) {
        return executions
      }

      const admission = { workClass, kind, reason: 'admission_rejected' as const, cohort: 'none' }

      return [...executions, { ...admission, count: admissionRejected ?? 0 }]
    }),
  )
}

// a zero for every series without rows, so alerts always see the series
export function buildTelemetrySnapshot(
  readings: TelemetryReadings,
  contracts: readonly TelemetryContract[],
): OperationsTelemetrySnapshot {
  const pendingAgeByClass = new Map(readings.oldestPending.map((row) => [row.workClass, row.ageMs]))
  const latenessByKind = new Map(readings.scheduleLateness.map((row) => [row.kind, row.latenessMs]))
  const scheduledContracts = contracts.filter(({ scheduled }) => scheduled === true)

  return {
    observedAt: readings.observedAt.toISOString(),
    oldestPending: workClasses.map((workClass) => ({ workClass, ageMs: pendingAgeByClass.get(workClass) ?? 0 })),
    deadLetters: deadLetterSeries(readings, contracts),
    scheduleLateness: scheduledContracts.map(({ kind }) => ({ kind, latenessMs: latenessByKind.get(kind) ?? 0 })),
  }
}

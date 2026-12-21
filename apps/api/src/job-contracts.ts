import { accountsJobContracts } from '@brawltome/accounts'
import { clanJobContracts } from '@brawltome/clan'
import { discoveryJobContracts } from '@brawltome/discovery'
import { esportsJobContracts } from '@brawltome/esports'
import { playerJobContracts } from '@brawltome/player'
import type { JobContract } from '@brawltome/queue'
import { rankingJobContracts } from '@brawltome/ranking'
import { statisticsJobContracts } from '@brawltome/statistics'

// the API's queue has no jobs but still reports their telemetry, so the kinds come from the contracts
export const jobContracts: ReadonlyArray<JobContract<unknown>> = [
  ...rankingJobContracts,
  ...discoveryJobContracts,
  ...clanJobContracts,
  ...playerJobContracts,
  ...statisticsJobContracts,
  ...esportsJobContracts,
  ...accountsJobContracts,
]

function listKinds(contracts: ReadonlyArray<JobContract<unknown>>): string[] {
  const kinds = contracts.map(({ kind }) => kind)
  const repeated = kinds.filter((kind, index) => kinds.indexOf(kind) !== index)

  if (repeated.length > 0) {
    throw new Error(`list job contracts: kinds listed twice: ${repeated.join(', ')}`)
  }

  return kinds
}

export const operationKinds: readonly string[] = listKinds(jobContracts)

export function checkJobKinds(jobs: ReadonlyArray<{ kind: string }>): void {
  const jobKinds = new Set(jobs.map(({ kind }) => kind))
  const contractKinds = new Set(operationKinds)

  const withoutContract = [...jobKinds].filter((kind) => !contractKinds.has(kind))
  const withoutJob = operationKinds.filter((kind) => !jobKinds.has(kind))

  if (withoutContract.length > 0) {
    throw new Error(`start worker: jobs without a contract: ${withoutContract.join(', ')}`)
  }

  if (withoutJob.length > 0) {
    throw new Error(`start worker: contracts without a job: ${withoutJob.join(', ')}`)
  }
}

// the worker's interactive admissions planner activates only the kinds whose contract reserves admission
export function checkAdmissionReservingContracts(contracts: ReadonlyArray<JobContract<unknown>>): void {
  if (!contracts.some(({ reservesAdmission }) => reservesAdmission)) {
    throw new Error('start worker: no job contract reserves admission, so no interactive refresh would be activated')
  }
}

import type { WorkClass } from '../model'
import type { JobContract } from './job-definition'

export function assertValidJobInput(job: JobContract<unknown>, workClass: WorkClass, payload: unknown): void {
  if (!job.workClasses.includes(workClass)) {
    throw new Error(`validate job ${job.kind}: work class ${workClass} is not allowed`)
  }

  job.parsePayload(payload, workClass)
}

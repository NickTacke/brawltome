import type { JobDefinition } from './job-definition'

export type JobRegistry = {
  get(kind: string): JobDefinition<unknown>
}

export function createJobRegistry(jobs: ReadonlyArray<JobDefinition<unknown>>): JobRegistry {
  const jobsByKind = new Map<string, JobDefinition<unknown>>()

  for (const job of jobs) {
    if (jobsByKind.has(job.kind)) {
      throw new Error(`register job ${job.kind}: kind is already registered`)
    }

    jobsByKind.set(job.kind, job)
  }

  return {
    get(kind) {
      const job = jobsByKind.get(kind)

      if (!job) {
        throw new Error(`find job for kind ${kind}: no job is registered`)
      }

      return job
    },
  }
}

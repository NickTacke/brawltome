import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ApiClient, ClaimedReplay } from './api-client'
import type { OlderReplays } from './older-replays'
import type { PlayAnswer, ProcessPool } from './process-pool'

export type WorkerDeps = {
  api: ApiClient
  pool: ProcessPool
  olderReplays: OlderReplays
  // where claimed replays are written for bh-native to read
  workDir: string
  renewEveryMs: number
  // sent with each claim, so the api queues art again once the worker exports a new format
  artFormat: number | null
}

// claims one replay, plays it and sends the answer. one of an older patch is only handed over to olderReplays
export async function runOnce(deps: WorkerDeps): Promise<'idle' | 'done'> {
  // with no bh-native running every claim would fail its job, so nothing is claimed until one is back
  if (!deps.pool.isReady()) {
    return 'idle'
  }

  const job = await deps.api.claim({ ...deps.pool.report(), artFormat: deps.artFormat })

  if (!job) {
    return 'idle'
  }

  const held = holdJob(deps, job)
  let isHandedOver = false

  try {
    writeFileSync(held.path, job.bytes)

    const answer = await deps.pool.playOnNewest(held.path)

    if (answer.kind !== 'older-patch') {
      await sendAnswer(deps.api, job, answer)

      return 'done'
    }

    isHandedOver = true

    await deps.olderReplays.add({
      play: async () => {
        try {
          await sendAnswer(deps.api, job, await deps.pool.playOnOlder(held.path, answer.replayVersion))
        } finally {
          held.letGo()
        }
      },
      giveBack: async () => {
        held.letGo()
        await deps.api.release(job.jobId, job.leaseToken)
      },
    })
  } finally {
    if (!isHandedOver) {
      held.letGo()
    }
  }

  return 'done'
}

// keeps the job's lease until it is let go, which also removes the replay's file
function holdJob(deps: WorkerDeps, job: ClaimedReplay): { path: string; letGo: () => void } {
  // bh-native names its answer after the file, so the job id makes it unique
  const path = join(deps.workDir, `${job.jobId}.replay`)

  const renewal = setInterval(() => {
    deps.api.renew(job.jobId, job.leaseToken).catch((error: unknown) => console.error(`renew job ${job.jobId}:`, error))
  }, deps.renewEveryMs)

  return {
    path,
    letGo: () => {
      clearInterval(renewal)
      rmSync(path, { force: true })
    },
  }
}

async function sendAnswer(api: ApiClient, job: ClaimedReplay, answer: PlayAnswer): Promise<void> {
  if (answer.kind === 'line') {
    await api.result(job.jobId, job.leaseToken, answer.raw)
  } else {
    await api.failure(job.jobId, job.leaseToken, answer.code, answer.message)
  }
}

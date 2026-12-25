import { randomUUID } from 'node:crypto'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import type { ObjectStore } from '../domain/object-store'
import { replaysModule } from '../index'
import type { WorkerReport } from '../jobs'
import { claimJob, completeJob } from '../jobs'
import type { ReplaysDeps } from '../model'
import { uploadReplays } from '../upload'
import { fakeReplay } from './fixtures/replays'

// the client tables point at the keys, so a test database needs both, in this order
export const replaysTestModules = [...apiKeysTestModules, replaysModule] as const

// keys() comes back sorted
export function createMemoryObjectStore(): ObjectStore & { keys(): string[] } {
  const objects = new Map<string, Uint8Array>()

  return {
    async put(key, body) {
      objects.set(key, body.slice())
    },

    async get(key) {
      return objects.get(key)?.slice() ?? null
    },

    async delete(key) {
      objects.delete(key)
    },

    keys() {
      return [...objects.keys()].sort()
    },
  }
}

// an operator's upload of a new file, parsed into the match whose id comes back. nothing else may wait in the queue
export async function storeParsedMatch(deps: ReplaysDeps, report: WorkerReport, line: string): Promise<string> {
  const { sql } = deps.database
  const accountId = randomUUID()

  await sql`INSERT INTO accounts.users (id) VALUES (${accountId})`

  const files = [new File([new Uint8Array(fakeReplay().bytes)], 'a.replay')]
  const [upload] = await uploadReplays(deps, { accountId, isOperator: true, files })
  const claimed = await claimJob(deps, report)

  const outcome = await completeJob(deps, {
    jobId: claimed?.jobId as string,
    leaseToken: claimed?.leaseToken as string,
    line,
  })

  if (outcome !== 'completed') {
    throw new Error(`parse an upload for the test: ${outcome}`)
  }

  const [match] = await sql<Array<{ id: string }>>`
    SELECT match_id AS id FROM replays.match_uploads WHERE upload_id = ${upload?.uploadId as string}
  `

  return match?.id
}

// resolves once a query in this test database waits for a lock
export async function untilLockWait({ sql }: TestDatabase): Promise<void> {
  for (let attempt = 0; attempt < 200; attempt++) {
    const [row] = await sql<Array<{ waiting: number }>>`
      SELECT count(*)::int AS waiting FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'
    `

    if ((row?.waiting ?? 0) > 0) {
      return
    }

    await Bun.sleep(10)
  }

  throw new Error('no query started waiting for a lock')
}

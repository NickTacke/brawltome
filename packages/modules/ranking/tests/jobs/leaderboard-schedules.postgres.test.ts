import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { CreateLeaderboardDeepCrawlSchedule, CreateLeaderboardSchedule } from '@brawltome/queue'
import { queueModule } from '@brawltome/queue'
import { reconcileLeaderboardDeepCrawlSchedule, reconcileLeaderboardSchedule } from '../../jobs/leaderboard-schedules'

const hourMs = 60 * 60 * 1000

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'leaderboard_schedules', modules: [queueModule] })
}, 20_000)

afterAll(async () => {
  await database?.drop()
}, 20_000)

function leaderboardSchedule(payloadIntervalMs: number): CreateLeaderboardSchedule {
  const scheduleKey = `rankings:1v1:${randomUUID()}`

  return {
    kind: 'leaderboard-1v1',
    scheduleKey,
    operationKeyPrefix: scheduleKey,
    workClass: 'leaderboard',
    intervalMs: hourMs,
    firstDueAt: '2026-01-01T00:00:00.000Z',
    payload: { pageDepth: 1, intervalMs: payloadIntervalMs },
    provenance: { source: 'leaderboard-schedules-test' },
  }
}

function deepCrawlSchedule(payloadIntervalMs: number): CreateLeaderboardDeepCrawlSchedule {
  const scheduleKey = `rankings:1v1:deep:${randomUUID()}`

  return {
    kind: 'leaderboard-deep-crawl',
    scheduleKey,
    operationKeyPrefix: scheduleKey,
    workClass: 'leaderboard',
    intervalMs: hourMs,
    firstDueAt: '2026-01-01T00:00:00.000Z',
    payload: { region: 'EU', intervalMs: payloadIntervalMs },
    provenance: { source: 'leaderboard-schedules-test' },
  }
}

async function countSchedules(scheduleKey: string): Promise<number> {
  const [row] = await database.sql<Array<{ count: number }>>`
    SELECT count(*)::int AS count FROM queue.schedules WHERE schedule_key = ${scheduleKey}
  `

  return row?.count ?? 0
}

describe('leaderboard schedules', () => {
  test('a leaderboard schedule is created only when its payload interval matches the schedule interval', async () => {
    const matching = leaderboardSchedule(hourMs)
    const mismatched = leaderboardSchedule(2 * hourMs)

    expect((await reconcileLeaderboardSchedule(database, matching)).outcome).toBe('created')

    await expect(reconcileLeaderboardSchedule(database, mismatched)).rejects.toThrow(
      'payload intervalMs must match the schedule intervalMs',
    )

    expect(await countSchedules(matching.scheduleKey)).toBe(1)
    expect(await countSchedules(mismatched.scheduleKey)).toBe(0)
  })

  test('a deep crawl schedule is created only when its payload interval matches the schedule interval', async () => {
    const matching = deepCrawlSchedule(hourMs)
    const mismatched = deepCrawlSchedule(2 * hourMs)

    expect((await reconcileLeaderboardDeepCrawlSchedule(database, matching)).outcome).toBe('created')

    await expect(reconcileLeaderboardDeepCrawlSchedule(database, mismatched)).rejects.toThrow(
      'payload intervalMs must match the schedule intervalMs',
    )

    expect(await countSchedules(matching.scheduleKey)).toBe(1)
    expect(await countSchedules(mismatched.scheduleKey)).toBe(0)
  })
})

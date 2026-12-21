import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import type { PlayerRefreshSettled } from '../../refresh/refresh-settled'
import { createPlayerRefreshSettledListener, playerRefreshSettledChannel } from '../../refresh/refresh-settled'

let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase({ label: 'player_refresh_settled', modules: [] })
}, 30_000)

afterAll(async () => {
  await database?.drop()
})

async function waitForEvents(events: PlayerRefreshSettled[], count: number) {
  const deadline = Date.now() + 5_000

  while (events.length < count) {
    if (Date.now() > deadline) {
      throw new Error(`expected ${count} settled events, got ${events.length}`)
    }

    await Bun.sleep(10)
  }
}

test('delivers settled payloads that parse and drops the rest', async () => {
  const events: PlayerRefreshSettled[] = []
  const refreshSettled = createPlayerRefreshSettledListener(database)
  const subscription = await refreshSettled.listenPlayerRefreshSettled((event) => events.push(event))

  const payloads = [
    JSON.stringify({ operationId: 'op-succeeded', brawlhallaId: 42, status: 'succeeded' }),
    'not json',
    JSON.stringify(['op-array']),
    JSON.stringify({ operationId: '', brawlhallaId: 42, status: 'succeeded' }),
    JSON.stringify({ operationId: 'x'.repeat(65), brawlhallaId: 42, status: 'succeeded' }),
    JSON.stringify({ operationId: 'op-zero', brawlhallaId: 0, status: 'succeeded' }),
    JSON.stringify({ operationId: 'op-running', brawlhallaId: 42, status: 'running' }),
    JSON.stringify({ operationId: 'op-dead', brawlhallaId: 43, status: 'dead_letter' }),
  ]

  try {
    // notifications arrive in commit order, so once the last one is in every earlier one was handled
    for (const payload of payloads) {
      await database.sql`SELECT pg_notify(${playerRefreshSettledChannel}, ${payload})`
    }

    await waitForEvents(events, 2)

    expect(events).toEqual([
      { operationId: 'op-succeeded', brawlhallaId: 42, status: 'succeeded' },
      { operationId: 'op-dead', brawlhallaId: 43, status: 'dead_letter' },
    ])
  } finally {
    await subscription.unlisten()
  }
})

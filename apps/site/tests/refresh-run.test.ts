import { describe, expect, test } from 'bun:test'
import type { RefreshAnswer } from '../src/components/refresh/refresh-answer'
import type { RefreshStatus } from '../src/components/refresh/refresh-run'
import { runRefresh } from '../src/components/refresh/refresh-run'
import { fakeRun } from './fake-run'

const refreshing: RefreshAnswer = { kind: 'refreshing', pollAfterSeconds: 2 }

describe('runRefresh', () => {
  test('a stale page shows the update, then the fresh data', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [refreshing], refreshedAfterLoads: 2 })

    await runRefresh(fake.run)

    expect(fake.statuses).toEqual(['updating', 'idle'])
    expect(fake.waitsMs).toEqual([2_000, 3_000])
    expect(fake.loads()).toBe(2)
  })

  test('data that turned fresh meanwhile is loaded once', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'fresh' }] })

    await runRefresh(fake.run)

    expect(fake.statuses).toEqual(['updating', 'idle'])
    expect(fake.loads()).toBe(1)
  })

  // another visitor may finish the refresh first, the page still has to show the new data before it stops trying
  test('fresh data that fails to load ends in a failure', async () => {
    const { run, statuses } = fakeRun<RefreshStatus>({ answers: [{ kind: 'fresh' }], failingLoads: true })

    await runRefresh(run)

    expect(statuses).toEqual(['updating', 'failed'])
  })

  test('the challenge answer is sent with the next request', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'verify', siteKey: 'site-key' }, refreshing] })

    await runRefresh(fake.run)

    expect(fake.tokens).toEqual([undefined, 'token'])
    expect(fake.statuses).toEqual(['updating', 'idle'])
  })

  test('an unanswered challenge cannot update', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'verify', siteKey: null }], challengeToken: null })

    await runRefresh(fake.run)

    expect(fake.tokens).toEqual([undefined])
    expect(fake.statuses).toEqual(['updating', 'failed'])
  })

  test('an admission refusal with a long wait gives up at once', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'refused', retryAfterSeconds: 900 }] })

    await runRefresh(fake.run)

    expect(fake.tokens).toHaveLength(1)
    expect(fake.statuses).toEqual(['updating', 'failed'])
  })

  test('a short refusal is tried twice more after the wait it names', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'refused', retryAfterSeconds: 10 }] })

    await runRefresh(fake.run)

    expect(fake.tokens).toHaveLength(3)
    expect(fake.waitsMs).toEqual([10_000, 10_000])
    expect(fake.statuses).toEqual(['updating', 'failed'])
  })

  test('a busy api is tried again and the refresh still lands', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'unavailable', retryAfterSeconds: 30 }, refreshing] })

    await runRefresh(fake.run)

    expect(fake.statuses).toEqual(['updating', 'idle'])
  })

  // another refresh of the player is still running; it can wait its turn on the game's api for several seconds
  test('a few-second wait is asked again for as long as the api says, then the refresh lands', async () => {
    const otherRefreshRunning: RefreshAnswer = { kind: 'unavailable', retryAfterSeconds: 2 }

    const fake = fakeRun<RefreshStatus>({
      answers: [otherRefreshRunning, otherRefreshRunning, otherRefreshRunning, otherRefreshRunning, refreshing],
    })

    await runRefresh(fake.run)

    expect(fake.tokens).toHaveLength(5)
    expect(fake.waitsMs.slice(0, 4)).toEqual([2_000, 2_000, 2_000, 2_000])
    expect(fake.statuses).toEqual(['updating', 'idle'])
  })

  test('few-second waits stop after 30 seconds in all', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [{ kind: 'unavailable', retryAfterSeconds: 2 }] })

    await runRefresh(fake.run)

    expect(fake.waitsMs.reduce((total, waitMs) => total + waitMs, 0)).toBe(30_000)
    expect(fake.tokens).toHaveLength(16)
    expect(fake.statuses).toEqual(['updating', 'failed'])
  })

  test('a request that throws counts as an unavailable api', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [refreshing] })
    const failing = { ...fake.run, request: () => Promise.reject(new Error('network down')) }

    await runRefresh(failing)

    expect(fake.statuses).toEqual(['updating', 'failed'])
  })

  test('failed reloads keep the page and end in a failure after the longest wait', async () => {
    const fake = fakeRun<RefreshStatus>({
      answers: [refreshing],
      failingLoads: true,
      refreshedAfterLoads: Number.POSITIVE_INFINITY,
    })

    await runRefresh(fake.run)

    const waitedMs = fake.waitsMs.reduce((total, waitMs) => total + waitMs, 0)

    expect(fake.statuses).toEqual(['updating', 'failed'])
    expect(waitedMs).toBeGreaterThanOrEqual(90_000)
    expect(fake.waitsMs.length).toBeLessThan(20)
  })

  test('a cancelled run stops without a final status', async () => {
    const fake = fakeRun<RefreshStatus>({ answers: [refreshing], refreshedAfterLoads: Number.POSITIVE_INFINITY })
    let isCancelled = false

    const leaveWhileWaiting = async () => {
      isCancelled = true
    }

    const cancelling = { ...fake.run, wait: leaveWhileWaiting, isCancelled: () => isCancelled }

    await runRefresh(cancelling)

    expect(fake.statuses).toEqual(['updating'])
    expect(fake.loads()).toBe(0)
  })
})

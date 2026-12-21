import { describe, expect, test } from 'bun:test'
import { readRankingConfig } from '../config'

describe('readRankingConfig', () => {
  test('uses the production defaults', () => {
    expect(readRankingConfig({})).toEqual({
      leaderboard: {
        pageDepth: 20,
        intervalMs: 15 * 60 * 1000,
        firstDueAt: '2020-01-01T00:00:00.000Z',
      },
      retention: {
        enabled: true,
        retentionHours: 24,
        maxGenerations: 20,
        intervalMs: 15 * 60 * 1000,
        firstDueAt: '2020-01-01T00:05:00.000Z',
      },
      deepCrawl: {
        enabled: true,
        intervalMs: 60 * 60 * 1000,
        firstDueAt: '2026-10-07T19:30:00.000Z',
        pageDelayMs: 150,
        soloIntervalMs: 3 * 60 * 60 * 1000,
        teamsIntervalMs: 6 * 60 * 60 * 1000,
      },
    })
  })

  test('bounds the leaderboard depth and interval', () => {
    expect(() => readRankingConfig({ LEADERBOARD_PAGE_DEPTH: '21' })).toThrow('LEADERBOARD_PAGE_DEPTH')

    for (const value of ['0', '59999', '60000.5', '86400001']) {
      expect(() => readRankingConfig({ LEADERBOARD_INTERVAL_MS: value })).toThrow('LEADERBOARD_INTERVAL_MS')
    }
  })

  test('bounds the deep crawl intervals and page delay', () => {
    expect(readRankingConfig({ DEEP_CRAWL_INTERVAL_MS: String(2 * 60 * 60 * 1000) }).deepCrawl.intervalMs).toBe(
      2 * 60 * 60 * 1000,
    )

    expect(readRankingConfig({ DEEP_CRAWL_ENABLED: 'false' }).deepCrawl.enabled).toBe(false)
    expect(readRankingConfig({ DEEP_CRAWL_PAGE_DELAY_MS: '0' }).deepCrawl.pageDelayMs).toBe(0)
    expect(() => readRankingConfig({ DEEP_CRAWL_PAGE_DELAY_MS: '5001' })).toThrow('DEEP_CRAWL_PAGE_DELAY_MS')

    for (const name of ['DEEP_CRAWL_INTERVAL_MS', 'DEEP_CRAWL_SOLO_INTERVAL_MS', 'DEEP_CRAWL_TEAMS_INTERVAL_MS']) {
      expect(() => readRankingConfig({ [name]: '60000' })).toThrow(name)
    }
  })

  test('reads a bounded ranking retention window and batch', () => {
    expect(readRankingConfig({ RANKING_RETENTION_HOURS: '48', RANKING_RETENTION_BATCH: '25' }).retention).toEqual({
      enabled: true,
      retentionHours: 48,
      maxGenerations: 25,
      intervalMs: 15 * 60 * 1000,
      firstDueAt: '2020-01-01T00:05:00.000Z',
    })

    // 24 hours is the decided policy floor; the database function enforces the same floor
    expect(readRankingConfig({ RANKING_RETENTION_HOURS: '24' }).retention.retentionHours).toBe(24)
    expect(readRankingConfig({ RANKING_RETENTION_BATCH: '200' }).retention.maxGenerations).toBe(200)

    for (const value of ['23', '2', '1', '0', '-24', '24.5', 'NaN', '8761']) {
      expect(() => readRankingConfig({ RANKING_RETENTION_HOURS: value })).toThrow('RANKING_RETENTION_HOURS')
    }

    for (const value of ['0', '201', '1001', '1.5']) {
      expect(() => readRankingConfig({ RANKING_RETENTION_BATCH: value })).toThrow('RANKING_RETENTION_BATCH')
    }
  })

  test('reads the on and off switches strictly', () => {
    expect(readRankingConfig({ RANKING_RETENTION_ENABLED: 'true' }).retention.enabled).toBe(true)
    expect(readRankingConfig({ RANKING_RETENTION_ENABLED: 'false' }).retention.enabled).toBe(false)

    for (const value of ['0', 'no', 'off', 'FALSE ', 'yes']) {
      expect(() => readRankingConfig({ RANKING_RETENTION_ENABLED: value })).toThrow('RANKING_RETENTION_ENABLED')
      expect(() => readRankingConfig({ DEEP_CRAWL_ENABLED: value })).toThrow('DEEP_CRAWL_ENABLED')
    }
  })
})

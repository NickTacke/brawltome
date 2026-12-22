import { describe, expect, test } from 'bun:test'
import type { PlayerReferenceQueries } from '@brawltome/player'
import { readNamedLeaderboard } from '../api/read-named-leaderboard'
import { readNamedRecentActivity } from '../api/read-named-recent-activity'
import type { RankingQueries } from '../domain/leaderboard-views'

type LeaderboardResult = Awaited<ReturnType<RankingQueries['getLeaderboard']>>
type RecentActivityResult = Awaited<ReturnType<RankingQueries['getRecentActivity']>>

const leaderboardInput = { mode: '2v2', region: 'EU', page: 1, pageSize: 30 } as const
const input1v1 = { ...leaderboardInput, mode: '1v1' } as const

function referencesNamingEveryone(lookedUp: number[] = []): PlayerReferenceQueries {
  return {
    byId: async (brawlhallaId) => {
      lookedUp.push(brawlhallaId)

      return { brawlhallaId, name: `Current ${brawlhallaId}`, aliases: [], bestLegendNameKey: 'bodvar' }
    },
  }
}

const playersNamingEveryone = { references: referencesNamingEveryone(), readGuilds: async () => new Map() }

function boardOf(entries: unknown[]): LeaderboardResult {
  return {
    status: 'fresh',
    snapshotId: '10000000-0000-4000-8000-000000000001',
    generationId: '10000000-0000-4000-8000-000000000002',
    mode: '2v2',
    region: 'EU',
    observedAt: '2026-08-09T12:00:00Z',
    publishedAt: '2026-08-09T12:00:01Z',
    expectedNextPublicationAt: '2026-08-09T12:15:00Z',
    provenance: { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 1 },
    page: 1,
    pageSize: 30,
    hasMore: false,
    totalRows: entries.length,
    highGames: 30,
    entries,
  } as LeaderboardResult
}

function activityOf(mode: '1v1' | '2v2', entries: unknown[]): RecentActivityResult {
  return {
    status: 'fresh',
    mode,
    region: 'EU',
    currentSnapshotId: '10000000-0000-4000-8000-000000000004',
    previousObservedAt: '2026-08-17T12:00:00Z',
    currentObservedAt: '2026-08-17T12:15:00Z',
    publishedAt: '2026-08-17T12:16:00Z',
    expectedNextPublicationAt: '2026-08-17T12:30:00Z',
    provenance: { source: 'brawlhalla-v1-ranked-leaderboard', contractVersion: 2, pageDepth: 20 },
    page: 1,
    pageSize: 30,
    hasMore: false,
    totalRows: entries.length,
    entries,
  } as RecentActivityResult
}

const standingValues = {
  region: 'EU',
  rating: 2100,
  peakRating: 2200,
  wins: 20,
  losses: 10,
  games: 30,
  tier: 'Diamond',
  dayChange: null,
}

const activityValues = { standing: 4, region: 'EU', rating: 2300, ratingDelta: -12, winsDelta: 1, lossesDelta: 2 }

function fixedTeam(first: { brawlhallaId: number; name: string }, second: { brawlhallaId: number; name: string }) {
  return { type: 'fixed-two-vs-two-team', players: [first, second] }
}

describe('readNamedLeaderboard', () => {
  test('keeps the row names of two local players on one account, with the best legend of that account', async () => {
    const couchTeam = fixedTeam({ brawlhallaId: 42, name: 'Ada' }, { brawlhallaId: 42, name: 'Ada•2' })

    const queries = {
      getLeaderboard: async () => boardOf([{ ...standingValues, standing: 1, sourceRank: 1, identity: couchTeam }]),
    }

    expect(await readNamedLeaderboard(queries, playersNamingEveryone, leaderboardInput)).toMatchObject({
      entries: [
        {
          identity: {
            players: [
              { name: 'Ada', bestLegendNameKey: 'bodvar' },
              { name: 'Ada•2', bestLegendNameKey: 'bodvar' },
            ],
          },
        },
      ],
    })
  })

  test('refuses a board the contract does not allow', async () => {
    const unavailableWithRows = {
      status: 'unavailable',
      reason: 'not_yet_published',
      mode: '3v3',
      page: 1,
      pageSize: 30,
      entries: [],
    } as unknown as LeaderboardResult

    const queries = { getLeaderboard: async () => unavailableWithRows }

    await expect(readNamedLeaderboard(queries, playersNamingEveryone, leaderboardInput)).rejects.toThrow()
  })
})

describe('readNamedRecentActivity', () => {
  test('names both players of a team, looking each up once', async () => {
    const lookedUp: number[] = []
    const team = fixedTeam({ brawlhallaId: 42, name: 'Ada' }, { brawlhallaId: 43, name: 'Bodvar' })

    const queries = {
      getRecentActivity: async () => activityOf('2v2', [{ ...activityValues, gamesDelta: 3, identity: team }]),
    }

    expect(await readNamedRecentActivity(queries, referencesNamingEveryone(lookedUp), leaderboardInput)).toMatchObject({
      entries: [
        {
          identity: {
            players: [
              { name: 'Current 42', bestLegendNameKey: 'bodvar' },
              { name: 'Current 43', bestLegendNameKey: 'bodvar' },
            ],
          },
        },
      ],
    })

    expect(lookedUp.toSorted((left, right) => left - right)).toEqual([42, 43])
  })

  test('refuses activity the contract does not allow', async () => {
    const player = { type: 'one-vs-one-player', player: { brawlhallaId: 42, name: 'Ada' } }
    const unknownField = { ...activityValues, gamesDelta: 3, online: true, identity: player }
    const gamesThatDoNotAddUp = { ...activityValues, gamesDelta: 4, identity: player }

    const valid = {
      getRecentActivity: async () => activityOf('1v1', [{ ...activityValues, gamesDelta: 3, identity: player }]),
    }

    expect(await readNamedRecentActivity(valid, referencesNamingEveryone(), input1v1)).toMatchObject({ totalRows: 1 })

    for (const entry of [unknownField, gamesThatDoNotAddUp]) {
      const queries = { getRecentActivity: async () => activityOf('1v1', [entry]) }

      await expect(readNamedRecentActivity(queries, referencesNamingEveryone(), input1v1)).rejects.toThrow()
    }
  })
})

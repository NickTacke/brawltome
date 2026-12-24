import { describe, expect, test } from 'bun:test'
import type { ReplayDataContract, ReplayParseContract } from '../src/replay-parses'
import { replayDataSchema, replayParseSchema } from '../src/replay-parses'

const data: ReplayDataContract = {
  version: 1,
  build: 'dev-1',
  patch: '11.00',
  isReliable: true,
  match: {
    mapId: 136,
    mapName: 'Big Crystal Temple',
    modeName: 'Stock',
    queue: 'ranked',
    isRanked: true,
    isCustom: false,
    hasTeams: false,
    stocks: 3,
    durationMs: 180000,
    players: [
      {
        slot: 1,
        team: 0,
        side: 1,
        brawlhallaId: 1001,
        name: 'Alpha',
        legendId: 65,
        legendName: 'IMUGI',
        legendDisplayName: 'Imugi',
      },
    ],
    result: { winningSide: 1, winningSlots: [1], endedBy: 'stocks' },
  },
  stats: [],
  timeline: null,
}

describe('replay data contract', () => {
  test('reads data of version 1', () => {
    expect(replayDataSchema.parse(data)).toEqual(data)
  })

  // a site checking our answers with this schema keeps working when a later release adds a field
  test('takes data with a field it does not know yet', () => {
    expect(replayDataSchema.safeParse({ ...data, rounds: [] }).success).toBe(true)
  })

  test('refuses data of another version', () => {
    expect(replayDataSchema.safeParse({ ...data, version: 2 }).success).toBe(false)
  })
})

describe('replay parse contract', () => {
  const queued: ReplayParseContract = {
    id: '0b7e7f1c-2b1e-4c1a-9d3e-5f6a7b8c9d0e',
    status: 'queued',
    visibility: 'public',
    patch: null,
    build: null,
    isReliable: null,
    failure: null,
    art: null,
  }

  test('reads a queued parse and a failed one', () => {
    expect(replayParseSchema.parse(queued)).toEqual(queued)

    const failed: ReplayParseContract = { ...queued, status: 'failed', failure: 'patch-not-supported' }

    expect(replayParseSchema.parse(failed)).toEqual(failed)
  })

  test('reads a done parse with the art of its match', () => {
    const art = { state: 'queued', manifestUrl: null, baseUrl: 'https://art.brawltome.app' } as const

    const done: ReplayParseContract = {
      ...queued,
      status: 'done',
      patch: '11.00',
      build: 'dev-1',
      isReliable: true,
      art,
    }

    expect(replayParseSchema.parse(done)).toEqual(done)
  })

  test('refuses a failure code it does not list', () => {
    expect(replayParseSchema.safeParse({ ...queued, status: 'failed', failure: 'game-error' }).success).toBe(false)
  })
})

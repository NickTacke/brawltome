import { describe, expect, test } from 'bun:test'
import { type ReplayDataContract, replayDataSchema } from '../src/replay-api'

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
    players: [{ slot: 1, team: 0, brawlhallaId: 1001, name: 'Alpha', legendId: 65, legendName: 'IMUGI' }],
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

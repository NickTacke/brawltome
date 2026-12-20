import { describe, expect, test } from 'bun:test'
import { gzipSync } from 'node:zlib'
import { replayDataSchema } from '@brawltome/contracts'
import { trimReplayData } from '../replay-data'
import type { InsightFixtureName } from './fixtures/insight-lines'
import { insightFixtureNames, insightLine } from './fixtures/insight-lines'
import { makeLine } from './fixtures/lines'

type RawLine = {
  stats: Record<string, Record<string, unknown>>
  timeline: {
    events: Array<Record<string, unknown>>
    state: Record<string, Record<string, unknown>>
    positions: Record<string, unknown>
  }
}

// what the match page draws with, and the players' inputs, which only the full timeline carries
const leftOutKeys = [
  'animation',
  'animations',
  'objectAnimations',
  'objects',
  'objectLooks',
  'look',
  'input',
  'inputBits',
]

// the bounds sit above the fixtures' sizes, so a field that adds tens of KB per player shows up here
const maxBytes: Record<'duel' | 'doubles', { raw: number; gzipped: number }> = {
  duel: { raw: 256 * 1024, gzipped: 64 * 1024 },
  doubles: { raw: 512 * 1024, gzipped: 128 * 1024 },
}

function readFixtureLine(name: InsightFixtureName): unknown {
  return JSON.parse(insightLine(name))
}

function keysIn(value: unknown, found = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) {
      keysIn(item, found)
    }

    return found
  }

  if (typeof value !== 'object' || value === null) {
    return found
  }

  for (const [key, child] of Object.entries(value)) {
    found.add(key)
    keysIn(child, found)
  }

  return found
}

describe('replay data', () => {
  test.each([...insightFixtureNames])('%s matches the version 1 schema exactly', (name: InsightFixtureName) => {
    const data = trimReplayData(readFixtureLine(name), 'dev-1')

    // the schema strips any key it doesn't name, so equality means the data has none
    expect(replayDataSchema.parse(data)).toEqual(data)
    expect(data).toMatchObject({ version: 1, build: 'dev-1', patch: '11.00' })
  })

  test.each([...insightFixtureNames])('%s has no animations, looks, objects or inputs', (name: InsightFixtureName) => {
    const keys = keysIn(trimReplayData(readFixtureLine(name), 'dev-1'))

    expect(leftOutKeys.filter((key) => keys.has(key))).toEqual([])
  })

  test.each([...insightFixtureNames])('%s stays within its size', (name: InsightFixtureName) => {
    const json = JSON.stringify(trimReplayData(readFixtureLine(name), 'dev-1'))
    const bounds = maxBytes[name.startsWith('duel') ? 'duel' : 'doubles']

    expect(json.length).toBeLessThan(bounds.raw)
    expect(gzipSync(json).length).toBeLessThan(bounds.gzipped)
  })

  test('keeps the players, their counters and every known event of the line', () => {
    const line = readFixtureLine('duel-a') as RawLine
    const data = trimReplayData(line, 'dev-1')

    expect(data.match.players.map((player) => player.slot)).toEqual([1, 2])
    expect(data.stats[0]).toMatchObject({ slot: 1, kos: 1, deaths: 3, damageDealt: 261.9 })
    expect(data.timeline?.events.length).toBe(line.timeline.events.length)
    expect(data.timeline?.state.map((state) => state.slot)).toEqual([1, 2])
    expect(data.timeline?.positions.slots.map((track) => track.slot)).toEqual([1, 2])
  })

  test('leaves out events of a type it does not know, and fields an event schema does not name', () => {
    const line = readFixtureLine('duel-a') as RawLine

    line.timeline.events = [
      { step: 400, type: 'taunt', player: 1 },
      { step: 401, type: 'jump', player: 1, air: false },
    ]

    expect(trimReplayData(line, 'dev-1').timeline?.events).toEqual([{ step: 401, type: 'jump', player: 1 }])
  })

  test('keeps the weapons the game has and drops any other block of the stats dump', () => {
    const line = readFixtureLine('duel-a') as RawLine
    const player = line.stats.Player1

    player.Cosmetics = { SkinId: 42, ColourId: 7 }
    player.ProxMine = { Hits: 2 }

    const weapons = trimReplayData(line, 'dev-1').stats[0]?.weapons ?? {}

    expect(Object.keys(weapons).sort()).toEqual(['Fists', 'Hammer', 'Unarmed'])
  })

  test('leaves out a key of state or positions that is no player slot', () => {
    const line = readFixtureLine('duel-a') as RawLine

    line.timeline.state.total = { ...line.timeline.state['1'] }
    line.timeline.positions.camera = { from: 0, x: [1], y: [2] }

    const data = trimReplayData(line, 'dev-1')

    expect(data.timeline?.state.map((state) => state.slot)).toEqual([1, 2])
    expect(data.timeline?.positions.slots.map((track) => track.slot)).toEqual([1, 2])
  })

  test('leaves out an event of a known type that is missing a field, and keeps the rest', () => {
    const line = readFixtureLine('duel-a') as RawLine

    line.timeline.events = [
      { step: 400, type: 'dodge', player: 1, kind: 'Dodge' },
      { step: 401, type: 'dodge', player: 1, kind: 'Dodge', direction: 'Left' },
    ]

    expect(trimReplayData(line, 'dev-1').timeline?.events).toEqual([
      { step: 401, type: 'dodge', player: 1, kind: 'Dodge', direction: 'Left' },
    ])
  })

  test('a series an older line does not record comes out empty', () => {
    const line = readFixtureLine('duel-a') as RawLine

    delete line.timeline.state['1']?.lastHit

    expect(trimReplayData(line, 'dev-1').timeline?.state[0]?.lastHit).toEqual([])
  })

  test('a custom room, which has no timeline, keeps its match and counters', () => {
    const data = trimReplayData(JSON.parse(makeLine({ queue: 'custom' })), 'dev-1')

    expect(data.timeline).toBeNull()
    expect(data.match.isCustom).toBe(true)
    expect(data.stats.length).toBe(2)
  })

  test('a line of a replay that did not play is refused', () => {
    expect(() => trimReplayData(JSON.parse(makeLine({ exit: 2 })), 'dev-1')).toThrow()
  })
})

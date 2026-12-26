import { describe, expect, test } from 'bun:test'
import type { PlayedLine } from '../domain/line'
import { candidateKey, parseReplayLine, UnknownFormatError } from '../domain/line'
import { insightLine } from './fixtures/insight-lines'
import { makeLine } from './fixtures/lines'

const played = (json: string) => parseReplayLine(json) as PlayedLine

describe('reading a bh-native line', () => {
  test('reads the match, its players and their stats', () => {
    const line = played(makeLine())

    expect(line.exit).toBe(0)
    expect(line.patch).toBe('11.00')
    expect(line.match.mapName).toBe('Big Crystal Temple')
    expect(line.match.isRanked).toBe(true)
    expect(line.match.durationMs).toBe(180000)
    expect(line.players.map((player) => player.brawlhallaId)).toEqual([1001, 1002])

    expect(line.players[0]).toMatchObject({
      slot: 1,
      name: 'Alpha',
      legendName: 'IMUGI',
      damageDealt: 322.22,
      dodges: 8,
      jumps: 105,
      timeInAirMs: 122256,
      teamKos: 0,
      weapons: { Axe: { Uses: 12, Hits: 5 }, Unarmed: { Uses: 3, Hits: 1 } },
    })

    expect(line.reliability).toEqual({ isReliable: true, failedChecks: [], unchecked: ['weapon', 'move'] })
  })

  test('reads real stock lines, whose stats dump has no score', () => {
    for (const name of ['duel-a', 'doubles-a'] as const) {
      const line = played(insightLine(name))

      expect(line.match.modeName).toBe('Stock')
      expect(line.players.map((player) => player.score)).toEqual(line.players.map(() => null))
    }
  })

  test('reads the skin of each player, and none from a dump without one', () => {
    const line = played(
      makeLine({
        players: [
          { slot: 1, brawlhallaId: 1001, name: 'Alpha', skinId: 351 },
          { slot: 2, brawlhallaId: 1002, name: 'Bravo' },
        ],
      }),
    )

    expect(line.players.map((player) => player.skinId)).toEqual([351, null])
  })

  test('reads the stocks each player started with, and none without a timeline', () => {
    const players = [
      { slot: 1, brawlhallaId: 1001, name: 'Alpha' },
      { slot: 2, brawlhallaId: 0, name: 'Bot', startingStocks: 99 },
    ]

    const recorded = played(makeLine({ queue: 'custom', hasTimeline: true, players }))
    const unrecorded = played(makeLine({ queue: 'custom', players }))

    expect(recorded.players.map((player) => player.startingStocks)).toEqual([3, 99])
    expect(unrecorded.players.map((player) => player.startingStocks)).toEqual([null, null])
  })

  test('reads a line whose timeline has no readable state, without the stocks', () => {
    const line = JSON.parse(makeLine())

    line.timeline.state = null

    expect(played(JSON.stringify(line)).players.map((player) => player.startingStocks)).toEqual([null, null])
  })

  test('keeps the score of a timed match', () => {
    const line = played(makeLine({ timed: true }))

    expect(line.players.map((player) => player.score)).toEqual([38, 38])
  })

  test('lists the failed checks of an unreliable match', () => {
    const line = played(makeLine({ isReliable: false }))

    expect(line.reliability.isReliable).toBe(false)
    expect(line.reliability.failedChecks).toEqual(['damage'])
  })

  test('reads a custom room without a timeline', () => {
    const line = played(makeLine({ queue: 'custom' }))

    expect(line.match.isCustom).toBe(true)
    expect(line.hasTimeline).toBe(false)
  })

  test('marks a line that has a timeline', () => {
    expect(played(makeLine()).hasTimeline).toBe(true)
  })

  test('reads an error line as just its exit code', () => {
    const line = parseReplayLine(makeLine({ exit: 3 }))

    expect(line.exit).toBe(3)
  })

  test('refuses a format it does not know', () => {
    expect(() => parseReplayLine(makeLine({ format: 2 }))).toThrow(UnknownFormatError)
  })

  test('gives the same match key whoever recorded it and however long it took', () => {
    const one = played(makeLine({ seconds: 10 }))

    const other = played(
      makeLine({
        seconds: 30,
        players: [
          { slot: 1, brawlhallaId: 1002, name: 'Bravo' },
          { slot: 2, brawlhallaId: 1001, name: 'Alpha' },
        ],
      }),
    )

    expect(candidateKey(one)).toBe(candidateKey(other))
    expect(candidateKey(one)).not.toBe(candidateKey(played(makeLine({ firstKoStep: 999 }))))
  })
})

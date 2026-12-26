import { describe, expect, test } from 'bun:test'
import type { ChartPart } from '../src/components/player/history/chart-parts'
import type { PlayerMatch } from '../src/components/player/history/player-matches'
import { matchesInPart, matchesOfMode, playerMatches } from '../src/components/player/history/player-matches'
import { matchOf } from './history-samples'

const playerId = 7

const evening: ChartPart = {
  key: 0,
  from: 0,
  to: 1,
  after: Date.parse('2026-12-22T18:00:00.000Z'),
  start: Date.parse('2026-12-22T20:00:00.000Z'),
  end: Date.parse('2026-12-22T22:00:00.000Z'),
  change: 0,
  games: 6,
  wins: 3,
}

function duelAt(id: string, playedAt: string | null) {
  return matchOf({ id, playedAt, sides: [[playerId], [20]] })
}

function doublesAt(id: string, partnerId: number, playedAt: string | null = null) {
  return matchOf({
    id,
    playedAt,
    sides: [
      [playerId, partnerId],
      [20, 21],
    ],
  })
}

function idsOf(matches: PlayerMatch[]): string[] {
  return matches.map(({ line }) => line.match.id)
}

describe('the partner in a match', () => {
  test('goes by the name on the ladder, a replay may have an older one', () => {
    const [match] = playerMatches([doublesAt('doubles', 9)], playerId, [{ brawlhallaId: 9, name: 'New Nine' }])

    expect(match?.partner).toEqual({ brawlhallaId: 9, name: 'New Nine' })
  })

  test('goes by the name in the replay when they are not on the ladder', () => {
    const [match] = playerMatches([doublesAt('doubles', 9)], playerId, [])

    expect(match?.partner).toEqual({ brawlhallaId: 9, name: 'Player 9' })
  })

  test('is nobody in 1v1', () => {
    expect(playerMatches([duelAt('duel', null)], playerId, [])[0]?.partner).toBeNull()
  })
})

describe('the matches of a mode', () => {
  const matches = playerMatches([duelAt('duel', null), doublesAt('doubles', 9)], playerId, [])

  test('are the ranked ones with that many players on a side', () => {
    expect(idsOf(matchesOfMode(matches, '1v1', 2))).toEqual(['duel'])
    expect(idsOf(matchesOfMode(matches, '2v2', 2))).toEqual(['doubles'])
  })

  test('leave out a custom match', () => {
    const custom = { ...duelAt('custom', null), isRanked: false, isCustom: true }
    const withCustom = playerMatches([custom, duelAt('duel', null)], playerId, [])

    expect(idsOf(matchesOfMode(withCustom, '1v1', 2))).toEqual(['duel'])
  })

  test('have the unranked ones with as many players among them, which the graph leaves out', () => {
    const at = '2026-12-22T19:00:00.000Z'
    const unranked = { ...duelAt('unranked', at), isRanked: false, queue: 'unranked' }
    const withUnranked = playerMatches([unranked, duelAt('duel', at), doublesAt('doubles', 9)], playerId, [])

    expect(idsOf(matchesOfMode(withUnranked, '1v1', 3))).toEqual(['unranked', 'duel'])
    expect(idsOf(matchesInPart(withUnranked, evening, '1v1', null))).toEqual(['duel'])
  })

  test('are all of them when none was in it', () => {
    const doubles = playerMatches([doublesAt('doubles', 9)], playerId, [])

    expect(idsOf(matchesOfMode(doubles, '1v1', 1))).toEqual(['doubles'])
  })

  test('stay all of them when an older page has one that was', () => {
    const withOlder = playerMatches([doublesAt('doubles', 9), duelAt('older duel', null)], playerId, [])

    expect(idsOf(matchesOfMode(withOlder, '1v1', 1))).toEqual(['doubles', 'older duel'])
  })
})

describe('the matches of some days of the graph', () => {
  test('were played after the reading before them, up to their last one', () => {
    const matches = playerMatches(
      [
        duelAt('next day', '2026-12-23T12:00:00.000Z'),
        duelAt('last', '2026-12-22T22:00:00.000Z'),
        duelAt('first', '2026-12-22T18:05:00.000Z'),
        duelAt('counted before', '2026-12-22T18:00:00.000Z'),
        duelAt('no time', null),
      ],
      playerId,
      [],
    )

    expect(idsOf(matchesInPart(matches, evening, '1v1', null))).toEqual(['last', 'first'])
  })

  test('go by when another site sent them when nothing says when they were played', () => {
    const sent = matchOf({ id: 'sent', arrivedAt: '2026-12-22T19:00:00.000Z', sides: [[playerId], [20]] })

    expect(idsOf(matchesInPart(playerMatches([sent], playerId, []), evening, '1v1', null))).toEqual(['sent'])
  })

  test('are the ones with the team of the graph', () => {
    const at = '2026-12-22T19:00:00.000Z'
    const matches = playerMatches([doublesAt('nine', 9, at), doublesAt('ten', 10, at)], playerId, [])

    expect(idsOf(matchesInPart(matches, evening, '2v2', { brawlhallaId: 10, name: 'Ten' }))).toEqual(['ten'])
  })

  test('are none in solo queue, a replay doesn’t say which queue a pair came from', () => {
    const matches = playerMatches([doublesAt('nine', 9, '2026-12-22T19:00:00.000Z')], playerId, [])

    expect(matchesInPart(matches, evening, 'solo2v2', null)).toEqual([])
  })
})

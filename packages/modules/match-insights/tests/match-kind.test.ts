import { describe, expect, test } from 'bun:test'
import { isInsightMatch, readMatchInsights } from '../index'
import { fixtureNames, readFixtureLine } from './fixtures'

type EditableLine = {
  stats: Record<string, object>
  match: {
    rules: { mode: { id: number; name: string }; hasTeams: boolean }
    players: Array<{ slot: number; team: number }>
  }
  reliability: { isReliable: boolean; checks: Array<{ name: string; passed: boolean }> }
  timeline?: { animations?: unknown }
}

function editableFixture(): EditableLine {
  return readFixtureLine('doubles-a') as EditableLine
}

describe('which matches get insights', () => {
  test.each(fixtureNames)('a stock %s with a timeline does', (name) => {
    expect(isInsightMatch(readFixtureLine(name))).toBe(true)
  })

  test('a timed match does, and goes to who scored most, however often they fell', () => {
    const line = editableFixture()

    line.match.rules.mode = { id: 1, name: 'Timed' }
    line.match.rules.hasTeams = false

    line.match.players.forEach(({ slot }) => {
      line.stats[`Player${slot}`] = { ...line.stats[`Player${slot}`], Score: slot === 3 ? 90 : 40, Deaths: slot }
    })

    const players = readMatchInsights(line, null)?.summary.players ?? []

    expect(isInsightMatch(line)).toBe(true)
    expect(players.map(({ score }) => score)).toEqual([40, 40, 90, 40])
    expect(players.filter(({ isWinner }) => isWinner).map(({ slot }) => slot)).toEqual([3])
  })

  test('an uneven stock match goes to the side with stocks left, however often it fell', () => {
    const line = editableFixture()

    const fallsBySlot = new Map([
      [1, 3],
      [2, 3],
      [3, 3],
      [4, 2],
    ])

    line.match.players.forEach((player) => {
      player.team = player.slot === 1 ? 1 : 2

      line.stats[`Player${player.slot}`] = {
        ...line.stats[`Player${player.slot}`],
        Deaths: fallsBySlot.get(player.slot),
      }
    })

    const players = readMatchInsights(line, null)?.summary.players ?? []

    expect(players.filter(({ isWinner }) => isWinner).map(({ slot }) => slot)).toEqual([2, 3, 4])
  })

  test('a free for all does, with every player on their own side', () => {
    const line = editableFixture()

    line.match.rules.hasTeams = false

    const insights = readMatchInsights(line, null)
    const players = insights?.summary.players ?? []
    const fewestFalls = Math.min(...players.map(({ falls }) => falls))

    expect(players.map(({ side }) => side)).toEqual(players.map(({ slot }) => slot))
    expect(players.every(({ isWinner, falls }) => isWinner === (falls === fewestFalls))).toBe(true)
  })

  test('a mode it can’t tell the winner of does not', () => {
    const line = editableFixture()

    line.match.rules.mode = { id: 9, name: 'Brawlball' }

    expect(isInsightMatch(line)).toBe(false)
    expect(readMatchInsights(line, null)).toBeNull()
  })

  test('a match with one side does not', () => {
    const line = editableFixture()

    line.match.players = line.match.players.filter(({ team }) => team === 1)

    expect(isInsightMatch(line)).toBe(false)
    expect(readMatchInsights(line, null)).toBeNull()
  })

  test('a mode bh-native hasn’t proven yet says nothing about the numbers, any other failed check does', () => {
    const line = editableFixture()

    const readWith = (failed: string[]) => {
      line.reliability = { isReliable: false, checks: failed.map((name) => ({ name, passed: false })) }

      return readMatchInsights(line, null)?.extras.isReliable
    }

    expect(readWith(['mode'])).toBe(true)
    expect(readWith(['mode', 'damage'])).toBe(false)
  })

  test('a line without a timeline, or no line at all, does not', () => {
    const line = editableFixture()

    delete line.timeline

    expect(isInsightMatch(line)).toBe(false)
    expect(readMatchInsights(line, null)).toBeNull()
    expect(isInsightMatch(null)).toBe(false)
    expect(isInsightMatch({ exit: 3 })).toBe(false)
  })

  test('a line that records no animations still gets them, stage marks included', () => {
    const line = editableFixture()

    delete line.timeline?.animations

    const insights = readMatchInsights(line, null)

    expect(insights?.insights.stage.marks.hits.length).toBeGreaterThan(0)
    expect(insights?.insights.stage.marks.tracks.length).toBe(4)
    expect(insights?.insights.stage.hasAnimations).toBe(false)
  })
})

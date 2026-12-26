import { describe, expect, test } from 'bun:test'
import { readMatchInsights } from '../src/read-match-insights'
import type { RawLine } from './derive'
import { asRawLine, statsOf, winningSides } from './derive'
import { readFixtureLine } from './fixtures'

const ownStocks = 99

// a duel whose loser started with stocks of their own, as a bot in a custom room can
function duelWithOwnStocks(): { line: RawLine; loser: number; winner: number } {
  const line = asRawLine(readFixtureLine('duel-a'))
  const winners = winningSides(line)
  const slots = line.match.players.map((player) => player.slot)
  const loser = slots.find((slot) => !winners.has(slot)) as number
  const winner = slots.find((slot) => winners.has(slot)) as number
  const state = line.timeline.state[loser]

  state.stocks = [
    [line.timeline.startStep, ownStocks],
    [line.timeline.endStep, 1],
  ]

  return { line, loser, winner }
}

describe('a player with stocks of their own', () => {
  const { line, loser, winner } = duelWithOwnStocks()
  const insights = readMatchInsights(line, null)
  const playerIn = (slot: number) => insights?.summary.players.find((player) => player.slot === slot)

  test('counts down from those, and wins with the most left', () => {
    const falls = statsOf(line, loser).Deaths as number

    expect(playerIn(loser)).toMatchObject({ stocksLeft: ownStocks - falls, isWinner: true })
    expect(playerIn(winner)?.isWinner).toBe(false)
  })

  test('leads by them from the start', () => {
    const extraStocks = ownStocks - line.match.rules.stocks
    const isFirst = insights?.summary.players[0]?.slot === loser

    expect(insights?.advantage[0]).toBe(isFirst ? extraStocks : -extraStocks)
  })
})

import { expect, test } from 'bun:test'
import { stockAt, stocksOf, timelineFromReplay } from '../src/index.ts'
import { replayTimeline } from './replay-timeline-fixture.ts'

const timeline = timelineFromReplay(replayTimeline())

test('stocksOf starts a stock at each respawn, or where play comes back after a KO', () => {
  expect(stocksOf(timeline, 1)).toEqual([
    { fromStep: 10, toStep: 80 },
    { fromStep: 80, toStep: 100 },
  ])

  const respawning = {
    ...timeline,
    startStep: 0,
    state: {
      '1': {
        animation: [],
        status: [
          [0, 'spawning'],
          [16, 'ko'],
          [330, 'respawning'],
          [374, 'live'],
          [3594, 'ko'],
          [3846, 'respawning'],
          [3890, 'live'],
        ] satisfies Array<[number, string]>,
      },
    },
  }

  expect(stocksOf(respawning, 1).map((stock) => stock.fromStep)).toEqual([0, 330, 3846])
})

test('stocksOf is one stock for a player with no status', () => {
  expect(stocksOf({ ...timeline, state: {} }, 1)).toEqual([{ fromStep: 10, toStep: 100 }])
})

test('stockAt picks the stock of the latest spawn at or before the step', () => {
  const stocks = stocksOf(timeline, 1)

  expect(stockAt(stocks, 5)).toBeUndefined()
  expect(stockAt(stocks, 10)).toEqual({ fromStep: 10, toStep: 80 })
  expect(stockAt(stocks, 79.5)).toEqual({ fromStep: 10, toStep: 80 })
  expect(stockAt(stocks, 80)).toEqual({ fromStep: 80, toStep: 100 })
})

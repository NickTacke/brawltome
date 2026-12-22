import { expect, test } from 'bun:test'
import { nextCheckMs } from '../src/components/matches/upload/check-times'

test('the page looks for read replays less often with time, and then no more', () => {
  const minute = 60_000

  expect([0, 2 * minute, 10 * minute, 30 * minute].map(nextCheckMs)).toEqual([3000, 10_000, 30_000, null])
})

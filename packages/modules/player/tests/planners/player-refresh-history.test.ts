import { describe, expect, test } from 'bun:test'
import { requirePlayerRefreshHistory } from '../../planners/player-refresh-history'

describe('requirePlayerRefreshHistory', () => {
  test('accepts a look-back up to the refresh window', () => {
    expect(() => requirePlayerRefreshHistory('ranked coverage planner', 30)).not.toThrow()
  })

  test('refuses a look-back past it, naming the planner', () => {
    expect(() => requirePlayerRefreshHistory('ranked coverage planner', 31)).toThrow(
      'ranked coverage planner reads 31 days of player refreshes, but succeeded ones are kept for 30',
    )
  })
})

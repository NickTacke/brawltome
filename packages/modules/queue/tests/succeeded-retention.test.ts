import { describe, expect, test } from 'bun:test'
import { succeededRetention } from '@brawltome/queue'

describe('succeededRetention', () => {
  test('lists the jobs with a window and leaves out the ones kept forever', () => {
    const retention = succeededRetention([
      { kind: 'player-discovery-projection', keepSucceededDays: 7 },
      { kind: 'statistics-publication' },
      { kind: 'interactive-player-refresh', keepSucceededDays: 30 },
    ])

    expect(retention).toEqual([
      { kind: 'player-discovery-projection', keepDays: 7 },
      { kind: 'interactive-player-refresh', keepDays: 30 },
    ])
  })

  test.each([0, -1, 1.5, Number.NaN])('refuses a window of %p days', (keepSucceededDays) => {
    expect(() => succeededRetention([{ kind: 'esports-refresh', keepSucceededDays }])).toThrow(
      'succeeded retention for job esports-refresh: keepSucceededDays must be a whole number of days, at least 1',
    )
  })
})

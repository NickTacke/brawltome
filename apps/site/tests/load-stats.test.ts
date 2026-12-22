import { describe, expect, setSystemTime, spyOn, test } from 'bun:test'
import { createStatsLoader } from '../src/server/load-stats'
import type { StubAnswer } from './api-stub'
import { apiUrl, stubFetch, useApiSettings } from './api-stub'
import {
  climberOf,
  climbersIn,
  hoursOf,
  laddersAnswerOf,
  laddersOf,
  legendOf,
  regionLadder,
  seasonOf,
} from './stats-fixtures'

const listed = [regionLadder('1v1', 'EU', { 1500: 40, 1700: 10 }), regionLadder('2v2', 'BRZ', { 1200: 7 })]
const answer = laddersAnswerOf(listed)
const ladders = laddersOf(listed)
const legends = seasonOf([legendOf('teros')])
const hours = hoursOf(['EU'])
const climbers = [climbersIn('EU', [climberOf(1, 100)])]

const answers: Record<string, unknown> = {
  '/ladders': answer,
  '/legends/season': legends,
  '/busiest-hours': hours,
  '/climbers': climbers,
}

function answerWith(changes: Record<string, StubAnswer> = {}) {
  return stubFetch((url) => {
    const path = url.replace(`${apiUrl}/v1`, '')

    return changes[path] ?? { status: 200, body: answers[path] }
  })
}

describe('loadStats', () => {
  useApiSettings()

  test('reads the four parts of the page, and once for visitors close together', async () => {
    const urls = answerWith()
    const load = createStatsLoader()

    expect(await load()).toEqual({ ladders, legends, hours, climbers })

    await load()

    expect(urls.toSorted()).toEqual(['/busiest-hours', '/climbers', '/ladders', '/legends/season'])
  })

  test.each([
    ['/legends/season', 'legends'],
    ['/busiest-hours', 'hours'],
    ['/climbers', 'climbers'],
  ])('leaves a section out when %s fails', async (path, section) => {
    answerWith({ [path]: { status: 500, body: {} } })

    expect(await createStatsLoader()()).toEqual({ ladders, legends, hours, climbers, [section]: null })
  })

  test('leaves a failing section alone for half a minute', async () => {
    const urls = answerWith({ '/climbers': { status: 500, body: {} } })
    const load = createStatsLoader()
    const climberReads = () => urls.filter((url) => url === '/climbers').length

    try {
      setSystemTime(new Date('2026-12-21T12:00:00.000Z'))
      await load()

      setSystemTime(new Date('2026-12-21T12:00:29.000Z'))
      await load()

      expect(climberReads()).toBe(1)

      setSystemTime(new Date('2026-12-21T12:00:30.000Z'))
      await load()

      expect(climberReads()).toBe(2)
    } finally {
      setSystemTime()
    }
  })

  test('waits longer for the ladders than for the sections it can do without', async () => {
    const timeout = spyOn(AbortSignal, 'timeout')

    answerWith()
    await createStatsLoader()()

    const limits = timeout.mock.calls.map(([timeoutMs]) => timeoutMs).toSorted((a, b) => a - b)

    expect(limits.slice(0, 3)).toEqual([3_000, 3_000, 3_000])
    expect(limits).toHaveLength(4)
    expect(limits[3]).toBeGreaterThan(3_000)
  })

  test('has no page without the ladders', async () => {
    answerWith({ '/ladders': { status: 500, body: {} } })

    await expect(createStatsLoader()()).rejects.toThrow('load the stats page: no ladders')
  })

  test.each([{ ratingStep: 20 }, { lowestRating: 0 }])('has no page on ladders counted with %p', async (change) => {
    answerWith({ '/ladders': { status: 200, body: { ...answer, ...change } } })

    await expect(createStatsLoader()()).rejects.toThrow('load the stats page: no ladders')
  })

  test('has no page before a season start is known', async () => {
    answerWith({ '/ladders': { status: 200, body: null } })

    await expect(createStatsLoader()()).rejects.toThrow('load the stats page: no ladders')
  })

  test('leaves out legends that are still about the season before', async () => {
    answerWith({ '/legends/season': { status: 200, body: { ...legends, season: 42 } } })

    expect((await createStatsLoader()()).legends).toBeNull()
  })
})

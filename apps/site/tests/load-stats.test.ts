import { describe, expect, setSystemTime, spyOn, test } from 'bun:test'
import { ladderModes, leaderboardRegions } from '@brawltome/contracts'
import { createStatsLoader } from '../src/server/load-stats'
import type { StubAnswer } from './api-stub'
import { apiUrl, stubFetch, stubLastSkins, useApiSettings } from './api-stub'
import {
  climberOf,
  climbersIn,
  hoursOf,
  ladderAnswerOf,
  laddersOf,
  legendOf,
  regionLadder,
  seasonOf,
} from './stats-fixtures'

const oneVsOne = { EU: { 1500: 40, 1700: 10 } }

const ladders = laddersOf(
  ladderModes.flatMap((mode) =>
    leaderboardRegions.map((region) =>
      regionLadder(mode, region, mode === '1v1' && region === 'EU' ? oneVsOne.EU : {}),
    ),
  ),
)

const legends = seasonOf([legendOf('teros')])
const hours = hoursOf(['EU'])
const climber = climberOf(1, 100)
const climbers = [climbersIn('EU', [climber])]
const dressedClimbers = [{ ...climbers[0], climbers: [{ ...climber, lastSkinId: 351 }] }]

const answers: Record<string, unknown> = {
  '/ladders/1v1': ladderAnswerOf('1v1', oneVsOne),
  '/ladders/2v2': ladderAnswerOf('2v2', {}),
  '/ladders/solo2v2': ladderAnswerOf('solo2v2', {}),
  '/legends/picks': legends,
  '/busiest-hours': hours,
  '/climbers': climbers,
}

function answerWith(changes: Record<string, StubAnswer> = {}) {
  stubLastSkins([{ brawlhallaId: 1, legendKey: climber.bestLegendNameKey ?? '', skinId: 351 }])

  return stubFetch((url) => {
    const path = url.replace(`${apiUrl}/v1`, '')

    return changes[path] ?? { status: 200, body: answers[path] }
  })
}

describe('loadStats', () => {
  useApiSettings()

  test('reads every part of the page, and once for visitors close together', async () => {
    const urls = answerWith()
    const load = createStatsLoader()

    expect(await load()).toEqual({ ladders, legends, hours, climbers: dressedClimbers })

    await load()

    expect(urls.toSorted()).toEqual(Object.keys(answers).toSorted())
  })

  test.each([
    ['/legends/picks', 'legends'],
    ['/busiest-hours', 'hours'],
    ['/climbers', 'climbers'],
  ])('leaves a section out when %s fails', async (path, section) => {
    answerWith({ [path]: { status: 500, body: {} } })

    expect(await createStatsLoader()()).toEqual({ ladders, legends, hours, climbers: dressedClimbers, [section]: null })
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

    // the first is for the skins of the climbers
    expect(limits.slice(0, 4)).toEqual([1_000, 3_000, 3_000, 3_000])
    expect(limits).toHaveLength(7)
    expect(limits[4]).toBeGreaterThan(3_000)
  })

  test('has no page without the ladders', async () => {
    answerWith({ '/ladders/2v2': { status: 500, body: {} } })

    await expect(createStatsLoader()()).rejects.toThrow('load the stats page: no ladders')
  })

  test('leaves out legends that are still about the season before', async () => {
    answerWith({ '/legends/picks': { status: 200, body: { ...legends, season: 42 } } })

    expect((await createStatsLoader()()).legends).toBeNull()
  })
})

import { describe, expect, spyOn, test } from 'bun:test'
import type { LadderAnswerContract } from '@brawltome/contracts'
import type { RegionLadder } from '../src/components/stats/ladder'
import { sum } from '../src/components/stats/ladder'
import { createLaddersLoader } from '../src/server/ladders'
import { siteTelemetry } from '../src/server/telemetry'
import { apiUrl, stubFetch, useApiSettings } from './api-stub'
import { ladderAnswerOf } from './stats-fixtures'

const oneVsOne = ladderAnswerOf('1v1', { EU: { 1500: 40 }, BRZ: { 1700: 10 } })
const teams = ladderAnswerOf('2v2', { EU: { 1200: 7 } })

function answerWith(answers: LadderAnswerContract[]): string[] {
  const byPath = new Map(answers.map((answer) => [`${apiUrl}/v1/ladders/${answer.mode}`, answer]))

  return stubFetch((url) => ({ status: byPath.has(url) ? 200 : 500, body: byPath.get(url) ?? {} }))
}

function filled(ladders: RegionLadder[] | undefined) {
  return ladders
    ?.map(({ mode, region, players }) => [mode, region, sum(players)])
    .filter(([, , players]) => players !== 0)
}

describe('createLaddersLoader', () => {
  useApiSettings()

  test('reads only the modes it was asked for', async () => {
    const paths = answerWith([oneVsOne, teams])
    const answer = await createLaddersLoader({ modes: ['1v1'] })()

    expect(paths).toEqual(['/ladders/1v1'])
    expect(answer).toMatchObject({ season: 43, startsAt: oneVsOne.seasonStartedAt })

    expect(filled(answer?.ladders)).toEqual([
      ['1v1', 'EU', 40],
      ['1v1', 'BRZ', 10],
    ])
  })

  test('has a ladder for every region, also one nobody is on', async () => {
    answerWith([teams])

    const answer = await createLaddersLoader({ modes: ['2v2'] })()

    expect(answer?.ladders).toHaveLength(9)
    expect(answer?.ladders.every(({ players }) => players.length === 230)).toBe(true)
  })

  test('empties a mode that is still about the season before', async () => {
    answerWith([{ ...oneVsOne, season: 42, seasonStartedAt: '2026-09-23T14:00:00.000Z' }, teams])

    const answer = await createLaddersLoader({ modes: ['1v1', '2v2'] })()

    expect(answer).toMatchObject({ season: 43, startsAt: teams.seasonStartedAt })
    expect(answer?.ladders).toHaveLength(18)
    expect(filled(answer?.ladders)).toEqual([['2v2', 'EU', 7]])
  })

  test('has nothing when one of the modes could not be read', async () => {
    spyOn(siteTelemetry.logger, 'error').mockImplementation(() => {})
    answerWith([oneVsOne])

    expect(await createLaddersLoader({ modes: ['1v1', '2v2'] })()).toBeNull()
  })
})

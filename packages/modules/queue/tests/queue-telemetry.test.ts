import { describe, expect, test } from 'bun:test'
import type { TelemetryContract } from '../domain/queue-telemetry'
import { buildTelemetrySnapshot, cohortOf } from '../domain/queue-telemetry'
import type { OperationsTelemetrySnapshot } from '../model'
import { workClasses } from '../model'

const emptyReadings = {
  observedAt: new Date('2026-11-09T12:00:00.000Z'),
  oldestPending: [],
  deadLetters: [],
  scheduleLateness: [],
}

const playerRefresh: TelemetryContract = {
  kind: 'interactive-player-refresh',
  workClasses: ['interactive', 'primary-monitoring'],
  reservesAdmission: true,
  scheduled: true,
  cohorts: ['recently-viewed', 'ranked-coverage'],
}

const leaderboard: TelemetryContract = { kind: 'leaderboard-1v1', workClasses: ['leaderboard'] }

const contracts: TelemetryContract[] = [
  { kind: 'clan-weekly-snapshot', workClasses: ['maintenance'], scheduled: true },
  playerRefresh,
  leaderboard,
]

function admissionSeries(deadLetters: OperationsTelemetrySnapshot['deadLetters']): string[] {
  return deadLetters
    .filter(({ reason }) => reason === 'admission_rejected')
    .map(({ kind, count }) => `${kind}:${count}`)
}

describe('queue telemetry snapshot', () => {
  test('reports a zero dead letter series for the clan weekly snapshot in every work class', () => {
    const { deadLetters } = buildTelemetrySnapshot(emptyReadings, contracts)
    const snapshotSeries = deadLetters.filter(({ kind }) => kind === 'clan-weekly-snapshot')

    expect(snapshotSeries).toHaveLength(6)
    expect(snapshotSeries.every(({ count, reason }) => count === 0 && reason === 'execution')).toBe(true)
  })

  test('reports dead letters for the kinds it is given and no other', () => {
    const { deadLetters } = buildTelemetrySnapshot(
      {
        ...emptyReadings,
        deadLetters: [{ workClass: 'maintenance', kind: 'proof', reason: 'execution', cohort: 'none', count: 2 }],
      },
      contracts,
    )

    expect(new Set(deadLetters.map(({ kind }) => kind))).toEqual(new Set(contracts.map(({ kind }) => kind)))
  })

  test('always reports admission rejections of a kind that reserves admission, and of others once they have some', () => {
    const quiet = buildTelemetrySnapshot(emptyReadings, contracts)

    const rejected = buildTelemetrySnapshot(
      {
        ...emptyReadings,
        deadLetters: [
          { workClass: 'leaderboard', kind: 'leaderboard-1v1', reason: 'admission_rejected', cohort: 'none', count: 2 },
        ],
      },
      contracts,
    )

    const playerRefreshSeries = workClasses.map(() => 'interactive-player-refresh:0')

    expect(admissionSeries(quiet.deadLetters)).toEqual(playerRefreshSeries)

    expect(admissionSeries(rejected.deadLetters).toSorted()).toEqual(
      [...playerRefreshSeries, 'leaderboard-1v1:2'].toSorted(),
    )
  })

  test('reports the schedule lateness of scheduled kinds only, zero when they are on time', () => {
    const { scheduleLateness } = buildTelemetrySnapshot(
      {
        ...emptyReadings,
        scheduleLateness: [
          { kind: 'clan-weekly-snapshot', latenessMs: 40 },
          { kind: 'leaderboard-1v1', latenessMs: 70 },
        ],
      },
      contracts,
    )

    expect(scheduleLateness).toEqual([
      { kind: 'clan-weekly-snapshot', latenessMs: 40 },
      { kind: 'interactive-player-refresh', latenessMs: 0 },
    ])
  })

  test('splits player refresh dead letters by cohort, so coverage can be told apart', () => {
    const { deadLetters } = buildTelemetrySnapshot(
      {
        ...emptyReadings,
        deadLetters: [
          {
            workClass: 'primary-monitoring',
            kind: 'interactive-player-refresh',
            reason: 'execution',
            cohort: 'ranked-coverage',
            count: 3,
          },
          {
            workClass: 'primary-monitoring',
            kind: 'interactive-player-refresh',
            reason: 'execution',
            cohort: 'none',
            count: 1,
          },
        ],
      },
      contracts,
    )

    const monitoring = deadLetters.filter(
      ({ workClass, kind, reason }) =>
        workClass === 'primary-monitoring' && kind === 'interactive-player-refresh' && reason === 'execution',
    )

    expect(monitoring.map(({ cohort, count }) => [cohort, count])).toEqual([
      ['none', 1],
      ['recently-viewed', 0],
      ['ranked-coverage', 3],
    ])

    expect(deadLetters.filter(({ kind }) => kind === 'leaderboard-1v1').every(({ cohort }) => cohort === 'none')).toBe(
      true,
    )
  })

  test('splits dead letters by cohort only in the work classes of the kind', () => {
    const { deadLetters } = buildTelemetrySnapshot(emptyReadings, contracts)

    const leaderboardCohorts = deadLetters
      .filter(
        ({ workClass, kind, reason }) =>
          workClass === 'leaderboard' && kind === 'interactive-player-refresh' && reason === 'execution',
      )
      .map(({ cohort }) => cohort)

    expect(leaderboardCohorts).toEqual(['none'])
  })

  test('reads the cohort from a payload, and none when the contract does not declare it', () => {
    expect(cohortOf({ cohort: 'ranked-coverage', brawlhallaId: 1 }, playerRefresh)).toBe('ranked-coverage')
    expect(cohortOf({ cohort: 'recently-viewed' }, playerRefresh)).toBe('recently-viewed')
    expect(cohortOf({ cohort: 'someone-else' }, playerRefresh)).toBe('none')
    expect(cohortOf({ brawlhallaId: 1 }, playerRefresh)).toBe('none')
    expect(cohortOf(null, playerRefresh)).toBe('none')
    expect(cohortOf({ cohort: 'recently-viewed' }, leaderboard)).toBe('none')
  })
})

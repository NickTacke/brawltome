import { describe, expect, test } from 'bun:test'
import { readPlayerConfig } from '../config'
import { readFreshnessPlannerConfig } from '../planners/freshness-planner'
import { readPlayerNameVerificationConfig } from '../planners/player-name-verification'
import { readRankedCoveragePlannerConfig } from '../planners/ranked-coverage-planner'

// not the real V0 window, so a reader that ignored the option would fail
const sourceWindowMs = 60_000

describe('readPlayerConfig', () => {
  test('reads each planner from the same settings', () => {
    const env = { FRESHNESS_BATCH: '7', RANKED_COVERAGE_ENABLED: 'true', PLAYER_NAME_VERIFICATION_PER_WINDOW: '3' }

    expect(readPlayerConfig(env, { sourceWindowMs })).toEqual({
      freshness: readFreshnessPlannerConfig(env),
      rankedCoverage: readRankedCoveragePlannerConfig(env),
      nameVerification: readPlayerNameVerificationConfig(env, sourceWindowMs),
    })
  })

  test('passes the source window to name verification', () => {
    expect(readPlayerConfig({}, { sourceWindowMs }).nameVerification.windowMs).toBe(sourceWindowMs)
  })

  test('refuses a bad value from any planner', () => {
    expect(() => readPlayerConfig({ FRESHNESS_BATCH: '0' }, { sourceWindowMs })).toThrow('FRESHNESS_BATCH')

    expect(() => readPlayerConfig({ RANKED_COVERAGE_ENABLED: 'yes' }, { sourceWindowMs })).toThrow(
      'RANKED_COVERAGE_ENABLED',
    )

    expect(() => readPlayerConfig({ PLAYER_NAME_VERIFICATION_PER_WINDOW: '151' }, { sourceWindowMs })).toThrow(
      'PLAYER_NAME_VERIFICATION_PER_WINDOW',
    )
  })
})

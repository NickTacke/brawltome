import { describe, expect, test } from 'bun:test'
import { readPlayerConfig } from '../config'

const sourceWindowMs = 15 * 60 * 1000

describe('readPlayerConfig', () => {
  test('reads every planner setting with its default', () => {
    const config = readPlayerConfig({}, { sourceWindowMs })

    expect(config.freshness.enabled).toBe(true)
    expect(config.rankedCoverage.enabled).toBe(false)
    expect(config.nameVerification).toMatchObject({ perWindow: 24, windowMs: sourceWindowMs })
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

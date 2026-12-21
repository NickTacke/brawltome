import { describe, expect, test } from 'bun:test'
import { checkDeployedMigrationsPresent } from '../src/check-deployed-migrations'
import { migrationModules } from '../src/modules'

const realMigrations = migrationModules.flatMap((module) => module.migrations)

describe('checkDeployedMigrationsPresent', () => {
  test('accepts the migrations of every module the runner loads, in any order', () => {
    expect(() => checkDeployedMigrationsPresent([...realMigrations].reverse())).not.toThrow()
  })

  test('rejects a missing deployed migration', () => {
    const withoutRankings = realMigrations.filter(({ identity }) => identity !== 'rankings/0004')

    expect(() => checkDeployedMigrationsPresent(withoutRankings)).toThrow(
      'deployed migration rankings/0004 is missing from the modules',
    )
  })
})

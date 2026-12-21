import { describe, expect, test } from 'bun:test'
import { checksumSql } from '@brawltome/foundation/migrations'
import { replaysModule } from '../index'
import { addExtracts } from '../migrations/0008-add-extracts'

describe('replays migrations', () => {
  test.each(replaysModule.migrations.map((migration) => [migration.identity, migration] as const))(
    '%s declares the checksum of its sql',
    (_identity, migration) => {
      expect(checksumSql(migration.sql)).toBe(migration.checksum)
    },
  )

  test('the extracts migration gives up the lock on replays.jobs after 5 seconds', () => {
    expect(addExtracts.sql).toStartWith("SET LOCAL lock_timeout = '5s';")
  })
})

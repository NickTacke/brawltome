import { describe, expect, test } from 'bun:test'
import { checksumSql } from '@brawltome/foundation/migrations'
import { replaysModule } from '../index'
import { addExtracts } from '../migrations/0008-add-extracts'
import { addListFields } from '../migrations/0011-add-list-fields'

describe('replays migrations', () => {
  test.each(replaysModule.migrations.map((migration) => [migration.identity, migration] as const))(
    '%s declares the checksum of its sql',
    (_identity, migration) => {
      expect(checksumSql(migration.sql)).toBe(migration.checksum)
    },
  )

  test.each([
    ['extracts', addExtracts],
    ['list fields', addListFields],
  ])('the %s migration gives up its lock on a table in use after 5 seconds', (_name, migration) => {
    expect(migration.sql).toStartWith("SET LOCAL lock_timeout = '5s';")
  })
})

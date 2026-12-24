import { describe, expect, test } from 'bun:test'
import { DEFAULT_REQUEST_LIMIT_PER_WINDOW } from '@brawltome/api-keys'
import { checksumSql } from '@brawltome/foundation/migrations'
import { replaysModule } from '../index'
import { addExtracts } from '../migrations/0008-add-extracts'
import { addListFields } from '../migrations/0011-add-list-fields'
import { moveClientTables } from '../migrations/0017-move-client-tables'
import { addClientRequestLimits } from '../migrations/replay-api/0003-add-client-request-limits'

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
    ['client request limits', addClientRequestLimits],
    ['client tables move', moveClientTables],
  ])('the %s migration gives up its lock on a table in use after 5 seconds', (_name, migration) => {
    expect(migration.sql).toStartWith("SET LOCAL lock_timeout = '5s';")
  })

  test('the client request limits migration leaves existing keys the budget they had', () => {
    expect(addClientRequestLimits.sql).toContain(`DEFAULT ${DEFAULT_REQUEST_LIMIT_PER_WINDOW}`)
  })
})

import { describe, expect, test } from 'bun:test'
import { DEFAULT_REQUEST_LIMIT_PER_WINDOW } from '@brawltome/api-keys'
import { checksumSql } from '@brawltome/foundation/migrations'
import { replayApiModule } from '../index'
import { addClientRequestLimits } from '../migrations/0003-add-client-request-limits'

describe('replay-api migrations', () => {
  test.each(replayApiModule.migrations.map((migration) => [migration.identity, migration] as const))(
    '%s declares the checksum of its sql',
    (_identity, migration) => {
      expect(checksumSql(migration.sql)).toBe(migration.checksum)
    },
  )

  test('the request limit migration gives up the lock on replay_api.clients after 5 seconds', () => {
    expect(addClientRequestLimits.sql).toStartWith("SET LOCAL lock_timeout = '5s';")
  })

  test('the request limit migration leaves existing keys the budget they had', () => {
    expect(addClientRequestLimits.sql).toContain(`DEFAULT ${DEFAULT_REQUEST_LIMIT_PER_WINDOW}`)
  })
})

import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { accountsTestModules } from '@brawltome/accounts/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import { restoreParsedAt } from '../migrations/0009-restore-parsed-at'

const connectionString = process.env.DATABASE_URL
const created = '2026-03-01T10:00:00.000Z'

// seeds a match reset by a reparse and one never read again, then runs 0009 over them once more
describe.skipIf(!connectionString)('replays 0009 restore parsed_at migration', () => {
  let database: TestDatabase

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'replays_restore_parsed_at',
      modules: [...accountsTestModules, replaysModule],
    })

    await insertMatch('1', '2026-12-21T12:00:00.000Z')
    await insertMatch('2', '2026-03-01T10:00:00.000500Z')

    await database.sql.begin((transaction) => transaction.unsafe(restoreParsedAt.sql))
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  async function insertMatch(digit: string, parsedAt: string): Promise<void> {
    const digest = `sha256:${digit.repeat(64)}`

    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked,
        timeline_key, created_at, parsed_at)
      VALUES (${digest}, 'key', '11.00', 1, 'dev-1', 136, 'Big Crystal Temple', 'Stock', true, false, false, false,
        180000, true, '[]', '[]', 'timeline', ${created}::text::timestamptz, ${parsedAt}::text::timestamptz)
    `
  }

  async function parsedAtOf(digit: string): Promise<string> {
    const [match] = await database.sql<Array<{ parsedAt: string }>>`
      SELECT to_char(parsed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') AS "parsedAt"
      FROM replays.matches WHERE digest = ${`sha256:${digit.repeat(64)}`}
    `

    return match?.parsedAt ?? ''
  }

  test('puts a reparsed match back at its first read', async () => {
    expect(await parsedAtOf('1')).toBe('2026-03-01T10:00:00.000000')
  })

  test('leaves a match never read again as it was', async () => {
    expect(await parsedAtOf('2')).toBe('2026-03-01T10:00:00.000500')
  })
})

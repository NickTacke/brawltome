import { afterAll, beforeAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { apiKeysTestModules } from '@brawltome/api-keys/testing'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase } from '@brawltome/foundation/testing'
import { replaysModule } from '../index'
import { addListedAt } from '../migrations/0014-add-listed-at'
import type { PatchReleaseDeps } from '../patch-release-upkeep'
import { settlePatchesIfDue } from '../patch-release-upkeep'
import { fakeReplay } from './fixtures/replays'
import { replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const now = new Date('2027-02-10T12:00:00.000Z')
const parsed = '2027-01-20T12:00:00.000Z'

type StoredMatch = { patch: string; fileTime?: string; parsedAt?: string }

describe.skipIf(!connectionString)('the time a match is listed at', () => {
  let database: TestDatabase
  let deps: PatchReleaseDeps
  let logged: Array<{ event: string; patches: unknown }>

  beforeAll(async () => {
    database = await createTestDatabase({ label: 'replays_times', modules: replaysTestModules })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.match_uploads, replays.matches, replays.uploads, replays.replay_files, replays.worker_reports
        CASCADE
    `

    await database.sql`DELETE FROM replays.patch_releases WHERE patch NOT LIKE '8.%' AND patch <> '11.02'`
    await database.sql`UPDATE replays.maintenance SET last_run_at = 'epoch' WHERE name = 'patch-releases'`

    logged = []

    deps = {
      database,
      logger: { error: (event, _error, attributes) => logged.push({ event, patches: attributes?.patches }) },
      readPatchNotes: async () => [],
    }
  })

  async function stored({ patch, fileTime, parsedAt = parsed }: StoredMatch): Promise<string> {
    const { digest } = fakeReplay()
    const accountId = randomUUID()
    const id = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`
    await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

    await database.sql`
      INSERT INTO replays.matches (id, digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
        is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked, parsed_at)
      VALUES (${id}, ${digest}, 'key', ${patch}, 1, 'dev-1', 1, 'Map', 'Stock', true, false, false, false, 180000, true,
        '[]', '[]', ${parsedAt}::text::timestamptz)
    `

    const [upload] = await database.sql<Array<{ id: string }>>`
      INSERT INTO replays.uploads (account_id, digest, byte_size, status, played_at)
      VALUES (${accountId}, ${digest}, 64, 'done', ${fileTime ?? null}::text::timestamptz) RETURNING id
    `

    await database.sql`INSERT INTO replays.match_uploads (match_id, upload_id) VALUES (${id}, ${upload.id})`

    return id
  }

  async function timesOf(id: string) {
    const [match] = await database.sql<Array<{ playedAt: Date | null; listedAt: Date }>>`
      SELECT played_at AS "playedAt", listed_at AS "listedAt" FROM replays.matches WHERE id = ${id}
    `

    return { playedAt: match?.playedAt?.toISOString() ?? null, listedAt: match?.listedAt.toISOString() }
  }

  async function untilSomeoneWaits(): Promise<void> {
    const [{ isWaiting }] = await database.sql<Array<{ isWaiting: boolean }>>`
      SELECT EXISTS (SELECT 1 FROM pg_locks WHERE NOT granted) AS "isWaiting"
    `

    if (!isWaiting) {
      await Bun.sleep(5)
      await untilSomeoneWaits()
    }
  }

  test('is when it was played, on an old patch too', async () => {
    const played = '2024-01-05T18:30:00.000Z'
    const match = await stored({ patch: '8.03', fileTime: played })

    await settlePatchesIfDue(deps, now)

    expect(await timesOf(match)).toEqual({ playedAt: played, listedAt: played })
  })

  test('is the end of its patch’s period when no file time counts', async () => {
    const copied = await stored({ patch: '8.03', fileTime: '2026-06-01T12:00:00.000Z' })
    const silent = await stored({ patch: '8.03' })

    await settlePatchesIfDue(deps, now)

    for (const match of [copied, silent]) {
      expect(await timesOf(match)).toEqual({ playedAt: null, listedAt: '2024-02-01T00:00:00.000Z' })
    }
  })

  test('is when it was read for the current patch, and stays so once the next one is out', async () => {
    const match = await stored({ patch: '11.02' })

    await settlePatchesIfDue(deps, now)
    expect(await timesOf(match)).toEqual({ playedAt: null, listedAt: parsed })

    deps.readPatchNotes = async () => [{ patch: '11.03', postedAt: new Date('2027-01-26T18:00:00.000Z') }]
    await settlePatchesIfDue(deps, new Date(now.getTime() + 60 * 60 * 1000))
    expect(await timesOf(match)).toEqual({ playedAt: null, listedAt: parsed })
  })

  test('takes a new patch’s release from its notes, which come out up to a week before it', async () => {
    const notes = { patch: '11.03', postedAt: new Date('2027-01-05T18:00:00.000Z') }
    const lastDays = await stored({ patch: '11.02', fileTime: '2027-01-09T20:00:00.000Z' })
    const copied = await stored({ patch: '11.02', fileTime: '2027-01-15T20:00:00.000Z' })

    deps.readPatchNotes = async () => [notes, { ...notes, postedAt: new Date('2027-01-12T18:00:00.000Z') }]
    await settlePatchesIfDue(deps, now)

    expect((await timesOf(lastDays)).playedAt).toBe('2027-01-09T20:00:00.000Z')
    expect(await timesOf(copied)).toEqual({ playedAt: null, listedAt: '2027-01-13T00:00:00.000Z' })
  })

  test('is not moved by a post that names a number which can’t be the next patch', async () => {
    const played = '2024-01-05T18:30:00.000Z'
    const old = await stored({ patch: '8.03', fileTime: played })
    const current = await stored({ patch: '11.02', fileTime: '2027-01-19T20:00:00.000Z' })
    const postedAt = new Date('2027-01-04T18:00:00.000Z')

    deps.readPatchNotes = async () => ['1.05', '12.15', '24.99', '11.02'].map((patch) => ({ patch, postedAt }))
    await settlePatchesIfDue(deps, now)

    expect((await timesOf(old)).playedAt).toBe(played)
    expect((await timesOf(current)).playedAt).toBe('2027-01-19T20:00:00.000Z')
  })

  test('follows from one patch to the next, also when the notes of one were missed', async () => {
    const postedOn = (patch: string, day: string) => ({ patch, postedAt: new Date(`${day}T18:00:00.000Z`) })

    deps.readPatchNotes = async () => [
      postedOn('12.00', '2027-02-09'),
      postedOn('11.05', '2027-01-26'),
      postedOn('11.03', '2027-01-05'),
    ]

    await settlePatchesIfDue(deps, now)

    const known = await database.sql<Array<{ patch: string }>>`
      SELECT patch FROM replays.patch_releases WHERE patch NOT LIKE '8.%' ORDER BY earliest_on
    `

    expect(known.map((release) => release.patch)).toEqual(['11.02', '11.03', '11.05', '12.00'])
  })

  test('takes an earlier time an upload brings while it waits for the match', async () => {
    const earlier = '2024-01-05T18:30:00.000Z'
    const match = await stored({ patch: '8.03', fileTime: '2024-01-20T18:30:00.000Z' })
    const holdsLock = Promise.withResolvers<void>()
    const mayCommit = Promise.withResolvers<void>()

    const upload = database.sql.begin(async (transaction) => {
      await transaction`SELECT 1 FROM replays.matches WHERE id = ${match} FOR UPDATE`

      await transaction`
        UPDATE replays.uploads SET played_at = ${earlier}::text::timestamptz
        WHERE id = (SELECT upload_id FROM replays.match_uploads WHERE match_id = ${match})
      `

      holdsLock.resolve()
      await mayCommit.promise
    })

    await holdsLock.promise

    const settled = settlePatchesIfDue(deps, now)

    await untilSomeoneWaits()
    mayCommit.resolve()
    await Promise.all([upload, settled])

    expect((await timesOf(match)).playedAt).toBe(earlier)
  })

  test('never counts a time after the match was read', async () => {
    const match = await stored({ patch: '11.02', fileTime: '2027-02-01T12:00:00.000Z' })

    await settlePatchesIfDue(deps, now)

    expect(await timesOf(match)).toEqual({ playedAt: null, listedAt: parsed })
  })

  test('is settled when the notes can’t be read, and a patch without a release is reported', async () => {
    const match = await stored({ patch: '11.02' })

    await database.sql`
      INSERT INTO replays.worker_reports (patch, first_reported_at)
      VALUES ('11.02', '2026-12-20'), ('11.03', '2027-01-10')
    `

    deps.readPatchNotes = async () => {
      throw new Error('offline')
    }

    await settlePatchesIfDue(deps, now)

    expect(await timesOf(match)).toEqual({ playedAt: null, listedAt: '2027-01-10T00:00:00.000Z' })

    expect(logged).toEqual([
      { event: 'replays.patch_releases.unread', patches: undefined },
      { event: 'replays.patch_releases.undated', patches: '11.03' },
    ])
  })

  test('is settled at most once an hour', async () => {
    const readPatchNotes = mock(async () => [])

    deps.readPatchNotes = readPatchNotes
    await settlePatchesIfDue(deps, now)
    await settlePatchesIfDue(deps, new Date(now.getTime() + 59 * 60 * 1000))
    expect(readPatchNotes).toHaveBeenCalledTimes(1)

    await settlePatchesIfDue(deps, new Date(now.getTime() + 60 * 60 * 1000))
    expect(readPatchNotes).toHaveBeenCalledTimes(2)
  })
})

describe.skipIf(!connectionString)('replays 0014 add listed_at migration', () => {
  let database: TestDatabase

  beforeAll(async () => {
    const before = replaysModule.migrations.slice(0, replaysModule.migrations.indexOf(addListedAt))

    database = await createTestDatabase({
      label: 'replays_listed_at',
      modules: [...apiKeysTestModules, { ...replaysModule, migrations: before }],
    })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  test('lists the matches already stored by when they were played, or read when no upload says', async () => {
    const played = '2026-12-10T20:00:00.000Z'
    const digests = [fakeReplay().digest, fakeReplay().digest]

    for (const [index, digest] of digests.entries()) {
      await database.sql`INSERT INTO replays.replay_files (digest, byte_size) VALUES (${digest}, 64)`

      await database.sql`
        INSERT INTO replays.matches (digest, candidate_key, patch, format, build, map_id, map_name, mode_name,
          is_ranked, is_custom, has_teams, has_team_damage, duration_ms, is_reliable, failed_checks, unchecked,
          parsed_at, played_at)
        VALUES (${digest}, 'key', '11.02', 1, 'dev-1', 1, 'Map', 'Stock', true, false, false, false, 180000, true, '[]',
          '[]', ${parsed}::text::timestamptz, ${index === 0 ? played : null}::text::timestamptz)
      `
    }

    await database.sql.begin((transaction) => transaction.unsafe(addListedAt.sql))

    const matches = await database.sql<Array<{ digest: string; listedAt: Date }>>`
      SELECT digest, listed_at AS "listedAt" FROM replays.matches
    `

    const listed = new Map(matches.map((match) => [match.digest, match.listedAt.toISOString()]))

    expect(digests.map((digest) => listed.get(digest))).toEqual([played, parsed])
  })
})

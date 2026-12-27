import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { Accounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { queueExtract } from '../extracts'
import { claimJob, completeJob } from '../jobs'
import type { ReplaysDeps } from '../model'
import { listMyReplays } from '../reads'
import { storeReplayFile } from '../replay-files'
import { uploadReplays } from '../upload'
import { makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules } from './testing'

const connectionString = process.env.DATABASE_URL
const hourMs = 60 * 60 * 1000
// the made-up match is on 11.00, which was out from 14 October to 18 November
const played = new Date('2026-11-05T18:30:00.000Z')
const laterCopy = new Date(played.getTime() + 24 * hourMs)

type Replay = ReturnType<typeof fakeReplay>
type SentFile = { replay: Replay; lastModified?: Date }

describe.skipIf(!connectionString)('when a match was played', () => {
  let database: TestDatabase
  let deps: ReplaysDeps
  // the player each account verified, for the accounts that did
  let verifiedPlayers: Map<string, number>

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'replays_played_at',
      modules: replaysTestModules,
    })
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    await database.sql`
      TRUNCATE replays.jobs, replays.match_uploads, replays.match_players, replays.matches, replays.uploads,
        replays.extracts, replays.replay_files, replays.art_jobs, replays.worker_reports
    `

    verifiedPlayers = new Map()

    const accounts = {
      getPrimaryPlayerVerificationState: async (accountId: string) => {
        const brawlhallaId = verifiedPlayers.get(accountId)

        return { primaryPlayer: brawlhallaId === undefined ? null : { brawlhallaId } }
      },
    } as unknown as Accounts

    deps = { database, objectStore: createMemoryObjectStore(), artStore: null, accounts, logger: silentLogger }
  })

  // the made-up match is between 1001 and 1002
  async function send(brawlhallaId: number, files: SentFile[]): Promise<string> {
    const accountId = randomUUID()

    await database.sql`INSERT INTO accounts.users (id) VALUES (${accountId})`
    verifiedPlayers.set(accountId, brawlhallaId)
    await sendAs(accountId, files)

    return accountId
  }

  async function sendAs(accountId: string, files: SentFile[]): Promise<void> {
    const times = files.flatMap((file) => (file.lastModified ? [file.lastModified.getTime()] : []))

    await uploadReplays(deps, {
      accountId,
      isOperator: false,
      files: files.map((file, index) => new File([new Uint8Array(file.replay.bytes)], `${index}.replay`)),
      ...(times.length > 0 ? { lastModifiedMs: times } : {}),
    })
  }

  async function keepPrivate(digest: string): Promise<void> {
    await database.sql`UPDATE replays.replay_files SET is_private = true WHERE digest = ${digest}`
  }

  async function parse(patch = '11.00'): Promise<void> {
    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })

    const outcome = await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine({ patch }),
    })

    expect(outcome).toBe('completed')
  }

  async function playedAt({ digest }: Replay): Promise<Date | null | undefined> {
    const [match] = await database.sql<Array<{ playedAt: Date | null }>>`
      SELECT played_at AS "playedAt" FROM replays.matches WHERE digest = ${digest}
    `

    return match?.playedAt
  }

  test('is the time its file was last changed, each file its own', async () => {
    const first = fakeReplay()
    const second = fakeReplay()

    await send(1001, [
      { replay: first, lastModified: played },
      { replay: second, lastModified: laterCopy },
    ])

    await parse()
    await parse()

    expect(await playedAt(first)).toEqual(played)
    expect(await playedAt(second)).toEqual(laterCopy)
  })

  test('a drop of more replays than the list’s limit is listed whole for an hour', async () => {
    const files = Array.from({ length: 5 }, () => ({ replay: fakeReplay() }))
    const accountId = await send(1001, files)

    expect(await listMyReplays(database.sql, accountId, 2)).toHaveLength(5)

    await database.sql`UPDATE replays.uploads SET created_at = created_at - interval '2 hours'`

    expect(await listMyReplays(database.sql, accountId, 2)).toHaveLength(2)
  })

  test('is unknown for an upload that does not say', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay }])
    await parse()

    expect(await playedAt(replay)).toBeNull()
  })

  test.each([
    ['in the future', () => new Date(Date.now() + hourMs)],
    ['from before the game', () => new Date('2013-06-01T00:00:00.000Z')],
  ])('is unknown for a file %s, which is taken all the same', async (_when, lastModified) => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: lastModified() }])
    await parse()

    expect(await playedAt(replay)).toBeNull()
  })

  test('moves back when a later uploader has the earlier file, and never forward', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: laterCopy }])
    await parse()
    await send(1002, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toEqual(played)

    await send(1002, [{ replay, lastModified: laterCopy }])
    await send(1001, [{ replay }])

    expect(await playedAt(replay)).toEqual(played)
  })

  test('is learned from the same file sent again, and moves back but never forward', async () => {
    const replay = fakeReplay()
    const accountId = await send(1001, [{ replay }])

    await parse()
    await sendAs(accountId, [{ replay, lastModified: laterCopy }])

    expect(await playedAt(replay)).toEqual(laterCopy)

    await sendAs(accountId, [{ replay, lastModified: played }])
    await sendAs(accountId, [{ replay, lastModified: laterCopy }])

    expect(await playedAt(replay)).toEqual(played)
  })

  test('is kept when the same file is sent again with a time that can’t be right', async () => {
    const replay = fakeReplay()
    const accountId = await send(1001, [{ replay, lastModified: laterCopy }])

    await parse()
    await sendAs(accountId, [{ replay, lastModified: new Date('2019-06-01T00:00:00.000Z') }])

    expect(await playedAt(replay)).toEqual(laterCopy)

    await sendAs(accountId, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toEqual(played)
  })

  test('is learned from the right file after one from a clock that is years behind', async () => {
    const replay = fakeReplay()
    const accountId = await send(1001, [{ replay, lastModified: new Date('2019-06-01T00:00:00.000Z') }])

    await parse()
    expect(await playedAt(replay)).toBeNull()

    await sendAs(accountId, [{ replay, lastModified: played }])
    expect(await playedAt(replay)).toEqual(played)
  })

  test('is learned from a file sent again while it still waits', async () => {
    const replay = fakeReplay()
    const accountId = await send(1001, [{ replay }])

    await sendAs(accountId, [{ replay, lastModified: played }])
    await parse()

    expect(await playedAt(replay)).toEqual(played)
  })

  test('is learned from anyone who uploads the match, as it may be a player’s other account', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: laterCopy }])
    await parse()
    await send(5005, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toEqual(played)
  })

  test('is not learned from somebody a private match turned away, sent again too', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay }])
    await parse()
    await keepPrivate(replay.digest)

    const stranger = await send(5005, [{ replay, lastModified: played }])

    await sendAs(stranger, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toBeNull()
  })

  test.each([
    ['11.01', '2026-11-20T18:30:00.000Z', '2026-11-20T18:30:00.000Z'],
    ['8.03', '2024-01-05T18:30:00.000Z', '2024-01-05T18:30:00.000Z'],
    ['8.03, on the day the next one came out', '2024-01-31T18:30:00.000Z', '2024-01-31T18:30:00.000Z'],
    ['8.03, from before it', '2023-12-20T18:30:00.000Z', null],
    ['8.03, copied later', '2026-11-20T18:30:00.000Z', null],
  ])('counts within the period of the match’s patch: %s', async (patch, lastModified, expected) => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: new Date(lastModified) }])
    await parse(patch.split(',')[0])

    expect((await playedAt(replay))?.toISOString() ?? null).toBe(expected)
  })

  test('is not moved by an uploader whose clock is years behind', async () => {
    const replay = fakeReplay()
    const yearsBehind = new Date('2019-06-01T00:00:00.000Z')

    await send(1001, [{ replay, lastModified: played }])
    await parse()
    await send(1002, [{ replay, lastModified: yearsBehind }])

    expect(await playedAt(replay)).toEqual(played)

    const together = fakeReplay()

    await send(1001, [{ replay: together, lastModified: played }])
    await send(1002, [{ replay: together, lastModified: yearsBehind }])
    await parse()

    expect(await playedAt(together)).toEqual(played)
  })

  test('is the earliest of the uploads that waited for the same parse', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: laterCopy }])
    await send(1002, [{ replay, lastModified: played }])
    await parse()

    expect(await playedAt(replay)).toEqual(played)
  })

  test('ignores the file of somebody a private match turns away', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: laterCopy }])
    await keepPrivate(replay.digest)
    await send(9999, [{ replay, lastModified: played }])
    await parse()
    await send(9998, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toEqual(laterCopy)
  })

  test('is learned from the first uploader of a match the replay api sent', async () => {
    const replay = fakeReplay()

    await storeReplayFile(deps, replay)
    await database.sql.begin((transaction) => queueExtract(deps.objectStore, transaction, replay))
    await parse()

    expect(await playedAt(replay)).toBeNull()

    await send(1001, [{ replay, lastModified: played }])

    expect(await playedAt(replay)).toEqual(played)
  })

  test('stays through a reparse', async () => {
    const replay = fakeReplay()

    await send(1001, [{ replay, lastModified: played }])
    await parse()
    await database.sql`INSERT INTO replays.jobs (digest, kind) VALUES (${replay.digest}, 'reparse')`
    await parse()

    expect(await playedAt(replay)).toEqual(played)
  })
})

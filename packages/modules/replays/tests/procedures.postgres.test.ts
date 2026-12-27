import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { TestDatabase } from '@brawltome/foundation/testing'
import { createTestDatabase, silentLogger } from '@brawltome/foundation/testing'
import { call, ORPCError } from '@orpc/server'
import { createInternalProcedures } from '../api/internal'
import { REPLAY_TIMELINE_TRIM } from '../domain/keys'
import { claimJob, completeJob } from '../jobs'
import { readMatchRecord } from '../match-lists'
import { insightLine } from './fixtures/insight-lines'
import { makeLine } from './fixtures/lines'
import { fakeReplay } from './fixtures/replays'
import { createMemoryObjectStore, replaysTestModules, storeParsedMatch } from './testing'

const connectionString = process.env.DATABASE_URL

describe.skipIf(!connectionString)('replay procedures', () => {
  let database: TestDatabase
  let objectStore: ReturnType<typeof createMemoryObjectStore>
  let accounts: ReturnType<typeof createPostgresAccounts>['accounts']
  let procedures: ReturnType<typeof createInternalProcedures>
  let operatorAccountId: string
  let discordIds = 0
  let brawlhallaIds = 2000
  let lastPlayed = Date.parse('2026-11-01T18:00:00.000Z')

  beforeAll(async () => {
    database = await createTestDatabase({
      label: 'replays_procedures',
      modules: replaysTestModules,
    })

    accounts = createPostgresAccounts(database).accounts
  }, 20_000)

  afterAll(async () => {
    await database?.drop()
  }, 20_000)

  beforeEach(async () => {
    objectStore = createMemoryObjectStore()
    operatorAccountId = randomUUID()

    procedures = createInternalProcedures({
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
      replays: { files: objectStore, art: null, operatorAccountIds: [operatorAccountId], isOpen: true },
    })
  })

  function visitor(sessionToken?: string) {
    return { context: { isInternalCaller: true, visitorSessionToken: sessionToken } }
  }

  async function signIn() {
    discordIds += 1

    return accounts.signInWithDiscord({
      providerAccountId: `replays-${discordIds}`,
      displayName: 'Ada',
      avatarHash: null,
    })
  }

  // what a finished Steam check leaves behind
  async function verify(accountId: string, brawlhallaId: number) {
    const attemptId = randomUUID()

    await database.sql`
      INSERT INTO accounts.primary_player_verification_attempts (id, account_id, proof_provider, proof_subject, idempotency_key, started_at)
      VALUES (${attemptId}, ${accountId}, 'steam', ${`steam-${attemptId}`}, ${attemptId}, clock_timestamp())
    `

    await database.sql`
      INSERT INTO accounts.primary_player_verification_outcomes
        (attempt_id, status, brawlhalla_id, player_name, evidence_source, evidence_checked_at, completed_at)
      VALUES (${attemptId}, 'verified', ${brawlhallaId}, 'Alpha', 'test', clock_timestamp(), clock_timestamp())
    `

    await database.sql`
      INSERT INTO accounts.primary_players (account_id, brawlhalla_id, player_name, verified_at, verification_attempt_id)
      VALUES (${accountId}, ${brawlhallaId}, 'Alpha', clock_timestamp(), ${attemptId})
    `
  }

  function replayFile() {
    return new File([fakeReplay().bytes], '[11.00] Big Crystal Temple.replay')
  }

  // each match a minute after the one before, while its patch was out
  async function parsedMatch(opponentId = 1002, opponentSkinId?: number): Promise<string> {
    const { account, sessionToken } = await signIn()
    const brawlhallaId = ++brawlhallaIds

    await verify(account.id, brawlhallaId)
    lastPlayed += 60_000
    await call(procedures.upload, { files: [replayFile()], lastModifiedMs: [lastPlayed] }, visitor(sessionToken))

    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }
    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine({
        players: [
          { slot: 1, brawlhallaId, name: 'Alpha' },
          { slot: 2, brawlhallaId: opponentId, name: 'Bravo', skinId: opponentSkinId },
        ],
      }),
    })

    const [match] = await database.sql<
      Array<{ id: string }>
    >`SELECT id FROM replays.matches ORDER BY created_at DESC LIMIT 1`

    return match?.id
  }

  // an operator's upload of a real 1v1, which the match page reads
  function insightMatch(line = insightLine()): Promise<string> {
    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }

    return storeParsedMatch(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null }, line)
  }

  function customInsightLine(): string {
    const line = JSON.parse(insightLine())

    line.match.rules = { ...line.match.rules, queue: 'custom', isRanked: false, isCustom: true }

    return JSON.stringify(line)
  }

  async function errorCode(work: Promise<unknown>): Promise<string> {
    const error = await work.then(() => null).catch((error: unknown) => error)

    return error instanceof ORPCError ? error.code : String(error)
  }

  test('upload needs a session', async () => {
    expect(await errorCode(call(procedures.upload, { files: [replayFile()] }, visitor()))).toBe('UNAUTHORIZED')
  })

  test('anyone signed in and an operator may upload', async () => {
    const { sessionToken } = await signIn()
    const result = await call(procedures.upload, { files: [replayFile()] }, visitor(sessionToken))

    expect(result.outcomes.map((outcome) => outcome.status)).toEqual(['queued'])

    const operator = await signIn()

    procedures = createInternalProcedures({
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
      replays: { files: objectStore, art: null, operatorAccountIds: [operator.account.id], isOpen: true },
    })

    const operatorResult = await call(procedures.upload, { files: [replayFile()] }, visitor(operator.sessionToken))

    expect(operatorResult.outcomes[0]?.status).toBe('queued')
  })

  // each asks for its uploader's player over a connection of its own, and there are fewer of those than uploads
  test('many uploads of one private match at once are all answered', async () => {
    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }
    const file = replayFile()
    const first = await signIn()

    await call(procedures.upload, { files: [file] }, visitor(first.sessionToken))

    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine({
        players: [
          { slot: 1, brawlhallaId: ++brawlhallaIds, name: 'Alpha' },
          { slot: 2, brawlhallaId: 1002, name: 'Bravo' },
        ],
      }),
    })

    await database.sql`UPDATE replays.replay_files SET is_private = true WHERE digest = ${claimed?.digest as string}`

    const strangers = await Promise.all(Array.from({ length: 20 }, () => signIn()))

    const answers = await Promise.all(
      strangers.map(({ sessionToken }) => call(procedures.upload, { files: [file] }, visitor(sessionToken))),
    )

    const rejections = answers.map(({ outcomes }) => outcomes[0]?.rejection)

    expect(rejections).toEqual(Array.from({ length: 20 }, () => 'not-your-match'))
  })

  test('match answers NOT_FOUND for an unknown id', async () => {
    expect(await errorCode(call(procedures.match, { id: randomUUID() }, visitor()))).toBe('NOT_FOUND')
  })

  test('a parsed match is readable with its players, and listed under each player', async () => {
    const matchId = await parsedMatch()

    const match = await call(procedures.match, { id: matchId }, visitor())

    expect(match).toMatchObject({ id: matchId, mapName: 'Big Crystal Temple', isReliable: true })
    expect(match.players.map((player) => player.brawlhallaId)).toEqual([brawlhallaIds, 1002])
    expect(match.players.map((player) => player.score)).toEqual([null, null])
    expect(match.replay).toEqual({ available: true, patch: '11.00', fileName: '[11.00] BigCrystalTemple.replay' })

    const listed = await call(procedures.playerMatches, { brawlhallaId: 1002 }, visitor())

    expect(listed.matches.map((summary) => summary.id)).toContain(matchId)
  })

  test('a match whose players have no id is readable, but not in the recent matches', async () => {
    const listed = await parsedMatch()
    const unlisted = await parsedMatch()

    await database.sql`UPDATE replays.match_players SET brawlhalla_id = 0 WHERE match_id = ${unlisted}`

    const match = await call(procedures.match, { id: unlisted }, visitor())
    const recent = await call(procedures.recentMatches, {}, visitor())
    const ids = recent.matches.map((summary) => summary.id)

    expect(match.players.map(({ brawlhallaId, name }) => ({ brawlhallaId, name }))).toEqual([
      { brawlhallaId: null, name: 'Alpha' },
      { brawlhallaId: null, name: 'Bravo' },
    ])

    expect(ids).toContain(listed)
    expect(ids).not.toContain(unlisted)
  })

  test('recent matches list every parsed match, newest first, each with its result and no picture yet', async () => {
    const older = await parsedMatch()
    const newer = await parsedMatch()

    const recent = await call(procedures.recentMatches, {}, visitor())
    const ids = recent.matches.map((summary) => summary.id)

    expect(ids.indexOf(newer)).toBeLessThan(ids.indexOf(older))
    expect(recent.matches[0]?.mapPictureUrl).toBeNull()
    expect(recent.matches[0]?.players.some((player) => player.isWinner)).toBe(true)

    expect((await call(procedures.recentMatches, { q: 'bravo' }, visitor())).matches).not.toEqual([])
    expect((await call(procedures.recentMatches, { q: 'nobody' }, visitor())).matches).toEqual([])
  })

  test('the next page starts right after the last match, even one microseconds before it', async () => {
    const later = await parsedMatch()
    const earlier = await parsedMatch()

    await database.sql`UPDATE replays.matches SET listed_at = '2026-11-18 21:00:00.000500+00' WHERE id = ${later}`
    await database.sql`UPDATE replays.matches SET listed_at = '2026-11-18 21:00:00.000497+00' WHERE id = ${earlier}`

    const micros = String(Date.parse('2026-11-18T21:00:00.000Z') * 1000 + 500)
    const cursor = Buffer.from(`${micros}|${later}`).toString('base64url')

    const next = await call(procedures.recentMatches, { cursor }, visitor())
    const ids = next.matches.map((summary) => summary.id)

    expect(ids).toContain(earlier)
    expect(ids).not.toContain(later)
  })

  test('your matches are the ones your verified player played in, whoever uploaded them', async () => {
    const { account, sessionToken } = await signIn()
    const yourId = ++brawlhallaIds

    await verify(account.id, yourId)

    const matchId = await parsedMatch(yourId)

    await parsedMatch()

    const mine = await call(procedures.myMatches, {}, visitor(sessionToken))

    expect(mine.player).toEqual({ brawlhallaId: yourId, name: 'Alpha' })
    expect(mine.matches.map((summary) => summary.id)).toEqual([matchId])
    expect(mine.record?.games).toBe(1)
    expect(mine.record?.legends).toHaveLength(1)
  })

  test('a visitor without a verified player has the matches they uploaded', async () => {
    const { sessionToken } = await signIn()
    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }

    await call(procedures.upload, { files: [replayFile()] }, visitor(sessionToken))

    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine({
        players: [
          { slot: 1, brawlhallaId: ++brawlhallaIds, name: 'Alpha' },
          { slot: 2, brawlhallaId: 1002, name: 'Bravo' },
        ],
      }),
    })

    const mine = await call(procedures.myMatches, {}, visitor(sessionToken))

    expect(mine).toMatchObject({ player: null, record: { games: 0 }, others: 1 })
    expect(mine.matches).toHaveLength(1)
  })

  test('a visitor without a verified player or an upload has no matches', async () => {
    const { sessionToken } = await signIn()

    const mine = await call(procedures.myMatches, {}, visitor(sessionToken))

    expect(mine).toEqual({
      player: null,
      record: { games: 0, wins: 0, draws: 0, unranked: 0, lastParsedAt: null, legends: [] },
      matches: [],
      nextCursor: null,
    })
  })

  test('a queue narrows your matches but not your record, and a limit cuts the page', async () => {
    const { account, sessionToken } = await signIn()
    const yourId = ++brawlhallaIds

    await verify(account.id, yourId)

    const first = await parsedMatch(yourId)
    const second = await parsedMatch(yourId)

    const doubles = await call(procedures.myMatches, { queue: '2v2' }, visitor(sessionToken))
    const newest = await call(procedures.myMatches, { queue: '1v1', limit: 1 }, visitor(sessionToken))

    const next = await call(
      procedures.myMatches,
      { queue: '1v1', limit: 1, cursor: newest.nextCursor ?? undefined },
      visitor(sessionToken),
    )

    expect(doubles.matches).toEqual([])
    expect(doubles.record?.games).toBe(2)
    expect(newest.matches.map((match) => match.id)).toEqual([second])
    expect(next.matches.map((match) => match.id)).toEqual([first])
    expect(next.record).toBeNull()
  })

  test('a search of your matches says on its first page what all it found adds up to', async () => {
    const { account, sessionToken } = await signIn()
    const yourId = ++brawlhallaIds

    await verify(account.id, yourId)
    await parsedMatch(yourId)
    await parsedMatch(yourId)

    const search = { q: 'bravo temple', limit: 1 }
    const first = await call(procedures.myMatches, search, visitor(sessionToken))
    const cursor = first.nextCursor ?? undefined
    const second = await call(procedures.myMatches, { ...search, cursor }, visitor(sessionToken))
    const none = await call(procedures.myMatches, { q: 'nobody' }, visitor(sessionToken))
    const blank = await call(procedures.myMatches, { q: ' ' }, visitor(sessionToken))

    expect(first.matches).toHaveLength(1)
    expect(first.found?.games).toBe(2)
    expect(second.matches).toHaveLength(1)
    expect(second).not.toHaveProperty('found')
    expect(none).toMatchObject({ matches: [], found: { games: 0, wins: 0, draws: 0 }, record: { games: 2 } })
    // an older site reads these strictly, and doesn't know the field
    expect(blank).not.toHaveProperty('found')

    const ofQueue = async (queue: '1v1' | 'ffa') =>
      (await call(procedures.myMatches, { q: 'bravo', queue }, visitor(sessionToken))).found?.games

    expect([await ofQueue('1v1'), await ofQueue('ffa')]).toEqual([2, 0])
  })

  test('a listed match says when its file was last changed, as its page does, and each player’s best string', async () => {
    const { account, sessionToken } = await signIn()
    const played = Date.parse('2026-11-10T18:30:00.000Z')

    await verify(account.id, 1001)
    await call(procedures.upload, { files: [replayFile()], lastModifiedMs: [played] }, visitor(sessionToken))

    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }
    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })
    const work = { jobId: claimed?.jobId as string, leaseToken: claimed?.leaseToken as string }

    await completeJob(deps, { ...work, line: makeLine() })

    const { matches } = await call(procedures.myMatches, {}, visitor(sessionToken))
    const [listed] = matches

    expect(listed?.playedAt).toBe(new Date(played).toISOString())
    expect(listed?.players.map((player) => player.bestString)).toEqual([null, null])

    const page = await call(procedures.match, { id: listed?.id }, visitor())

    expect(page).toMatchObject({ playedAt: listed?.playedAt, arrivedAt: null })
    expect(page.players[0]).not.toHaveProperty('bestString')
  })

  test('your matches need you to be signed in', async () => {
    expect(await errorCode(call(procedures.myMatches, {}, visitor()))).toBe('UNAUTHORIZED')
  })

  test('older replays are listed for the account that uploaded them, and for no one else', async () => {
    const uploader = await signIn()
    const other = await signIn()

    await verify(uploader.account.id, ++brawlhallaIds)
    await verify(other.account.id, ++brawlhallaIds)
    await call(procedures.upload, { files: [replayFile()] }, visitor(uploader.sessionToken))

    expect(await call(procedures.mine, undefined, visitor(uploader.sessionToken))).not.toHaveProperty('hasOlderMatches')

    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }
    const claimed = await claimJob(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null })

    const players = [
      { slot: 1, brawlhallaId: 0, name: 'Alpha' },
      { slot: 2, brawlhallaId: 0, name: 'Bravo' },
    ]

    await completeJob(deps, {
      jobId: claimed?.jobId as string,
      leaseToken: claimed?.leaseToken as string,
      line: makeLine({ players }),
    })

    const mine = await call(procedures.mine, undefined, visitor(uploader.sessionToken))
    const older = await call(procedures.myOlderMatches, {}, visitor(uploader.sessionToken))

    expect(mine.hasOlderMatches).toBe(true)
    expect(older.matches.map((match) => match.id)).toEqual([mine.replays[0]?.matchId as string])

    const searched = async (q: string) =>
      (await call(procedures.myOlderMatches, { q }, visitor(uploader.sessionToken))).matches.length

    expect([await searched('bravo'), await searched('nobody')]).toEqual([1, 0])

    expect(await call(procedures.mine, undefined, visitor(other.sessionToken))).toEqual({ replays: [] })
    expect((await call(procedures.myOlderMatches, {}, visitor(other.sessionToken))).matches).toEqual([])
    expect(await errorCode(call(procedures.myOlderMatches, {}, visitor()))).toBe('UNAUTHORIZED')
  })

  test('last skins are those of the newest match, a hidden one left out', async () => {
    const lastSkins = async (ids: string) => (await call(procedures.lastSkins, { ids }, visitor())).skins

    await parsedMatch(7001, 351)
    expect(await lastSkins('7001,7002')).toEqual([{ brawlhallaId: 7001, legendKey: 'imugi', skinId: 351 }])

    const plainMatchId = await parsedMatch(7001, 65)

    expect(await lastSkins('7001')).toEqual([{ brawlhallaId: 7001, legendKey: 'imugi', skinId: 65 }])

    // a match without a skin says nothing about the last one
    await parsedMatch(7001)
    expect(await lastSkins('7001')).toEqual([{ brawlhallaId: 7001, legendKey: 'imugi', skinId: 65 }])

    await database.sql`DELETE FROM replays.match_uploads WHERE match_id = ${plainMatchId}`

    await database.sql`
      UPDATE replays.replay_files SET is_private = true
      WHERE digest = (SELECT digest FROM replays.matches WHERE id = ${plainMatchId})
    `

    expect(await lastSkins('7001')).toEqual([{ brawlhallaId: 7001, legendKey: 'imugi', skinId: 351 }])
  })

  test('a match and the lists say which skin each player wore', async () => {
    const matchId = await parsedMatch(7003, 351)
    const { matches } = await call(procedures.playerMatches, { brawlhallaId: 7003 }, visitor())
    const match = await call(procedures.match, { id: matchId }, visitor())

    expect(matches[0]?.players.map((player) => player.skinId)).toEqual([null, 351])
    expect(match.players.map((player) => player.skinId)).toEqual([null, 351])
  })

  test('a bot with stocks of its own wins on the page, in the lists and in a record', async () => {
    const deps = { database, objectStore, artStore: null, accounts, logger: silentLogger }

    const line = makeLine({
      queue: 'custom',
      hasTimeline: true,
      players: [
        { slot: 1, brawlhallaId: 7004, name: 'Alpha', deaths: 2 },
        { slot: 2, brawlhallaId: 0, name: 'Bot', deaths: 18, startingStocks: 99 },
      ],
    })

    const matchId = await storeParsedMatch(deps, { build: 'dev-1', patches: ['11.00'], artFormat: null }, line)
    const match = await call(procedures.match, { id: matchId }, visitor())
    const { matches } = await call(procedures.playerMatches, { brawlhallaId: 7004 }, visitor())
    const record = await readMatchRecord(database.sql, 7004)

    expect(match.players.map((player) => player.isWinner)).toEqual([false, true])
    expect(match.insights?.summary.players.map((player) => player.isWinner)).toEqual([false, true])
    expect(matches[0]?.players.map((player) => player.isWinner)).toEqual([false, true])
    expect(record).toMatchObject({ games: 1, wins: 0 })
  })

  test('the insights of a match page have the skins too', async () => {
    const matchId = await insightMatch()
    const { players, insights } = await call(procedures.match, { id: matchId }, visitor())
    const skins = players.map((player) => player.skinId)

    expect(skins).toEqual([expect.any(Number), expect.any(Number)])
    expect(insights?.summary.players.map((player) => player.skinId)).toEqual(skins)
  })

  test('a malformed cursor starts from the first page instead of failing', async () => {
    const matchId = await parsedMatch()

    const badCursors = [
      `2026-11-14T00:00:00.000Z|${'-'.repeat(36)}`,
      '2026-11-14T00:00:00.000Z|zzzz',
      'not a date|00000000-0000-0000-0000-000000000000',
    ].map((raw) => Buffer.from(raw).toString('base64url'))

    for (const cursor of badCursors) {
      const listed = await call(procedures.playerMatches, { brawlhallaId: 1002, cursor }, visitor())

      expect(listed.matches.map((summary) => summary.id)).toContain(matchId)
    }
  })

  test('replayFile gives the bytes back, then GONE once the file is deleted', async () => {
    const matchId = await parsedMatch()

    const file = await call(procedures.replayFile, { id: matchId }, visitor())

    expect(file.name).toBe('[11.00] BigCrystalTemple.replay')
    expect(new Uint8Array(await file.arrayBuffer())[0]).toBe(0x78)

    await database.sql`
      UPDATE replays.replay_files SET deleted_at = clock_timestamp()
      WHERE digest = (SELECT digest FROM replays.matches WHERE id = ${matchId})
    `

    expect(await errorCode(call(procedures.replayFile, { id: matchId }, visitor()))).toBe('GONE')
  })

  test('playback gives the trimmed timeline, gzipped, and says whether replays are open', async () => {
    const matchId = await insightMatch()

    const match = await call(procedures.match, { id: matchId }, visitor())

    expect(match.playbackPath).toBe(`/match/${matchId}/playback/dev-1/1`)
    expect(match.art).toEqual({ state: 'none', manifestUrl: null, baseUrl: null })

    const playback = await call(procedures.playback, { id: matchId, build: 'dev-1', version: 1 }, visitor())
    const timeline = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await playback.body.bytes())))

    expect(playback.headers).toEqual({ 'x-replays-open': 'true' })
    expect(timeline).toMatchObject({ stepMs: 16, startStep: 375 })
    expect(timeline).not.toHaveProperty('events')
  })

  test('playback answers NOT_FOUND for a build the match was not parsed with', async () => {
    const matchId = await insightMatch()

    const input = { id: matchId, build: 'dev-0', version: 1 }

    expect(await errorCode(call(procedures.playback, input, visitor()))).toBe('NOT_FOUND')
  })

  test('a playback timeline trimmed by an older version is neither served nor asked for', async () => {
    const matchId = await insightMatch()
    const stale = Bun.gzipSync(new TextEncoder().encode('{"stale":true}'))

    await objectStore.put(`playback/${matchId}/dev-1.json.gz`, stale, 'application/gzip')
    await objectStore.put(`playback/${matchId}/dev-1/0.json.gz`, stale, 'application/gzip')

    const playback = await call(procedures.playback, { id: matchId, build: 'dev-1', version: 1 }, visitor())
    const timeline = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await playback.body.bytes())))

    expect(timeline).toMatchObject({ stepMs: 16 })
    expect(objectStore.keys()).toContain(`playback/${matchId}/dev-1/1.json.gz`)

    const olderInput = { id: matchId, build: 'dev-1', version: 0 }

    expect(await errorCode(call(procedures.playback, olderInput, visitor()))).toBe('NOT_FOUND')
  })

  test('timeline gives the full timeline in the replay api shape, kept with the replay api copy', async () => {
    const matchId = await insightMatch()

    const match = await call(procedures.match, { id: matchId }, visitor())

    expect(match.timelinePath).toBe(`/match/${matchId}/timeline/dev-1/${REPLAY_TIMELINE_TRIM}`)

    const input = { id: matchId, build: 'dev-1', version: REPLAY_TIMELINE_TRIM }
    const answer = await call(procedures.matchTimeline, input, visitor())
    const timeline = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await answer.body.bytes())))

    const [row] = await database.sql<
      Array<{ digest: string }>
    >`SELECT digest FROM replays.matches WHERE id = ${matchId}`

    expect(answer.headers).toEqual({ 'x-replays-open': 'true' })
    expect(timeline).toMatchObject({ build: 'dev-1', stepMs: 16, startStep: 375 })
    expect(timeline).toHaveProperty('events')

    const key = `replay-timeline/${row?.digest.replace(/^sha256:/, '')}/dev-1/${REPLAY_TIMELINE_TRIM}.json.gz`

    expect(objectStore.keys()).toContain(key)
  })

  test('a custom room nobody uploaded answers no visitor, though its site made it public', async () => {
    const matchId = await insightMatch(customInsightLine())
    const { players } = await call(procedures.match, { id: matchId }, visitor())
    const brawlhallaId = players[0]?.brawlhallaId as number

    const answers = async () => {
      const played = { id: matchId, build: 'dev-1' }
      const { matches } = await call(procedures.playerMatches, { brawlhallaId }, visitor())

      return {
        isListed: matches.some((match) => match.id === matchId),
        match: await errorCode(call(procedures.match, { id: matchId }, visitor())),
        file: await errorCode(call(procedures.replayFile, { id: matchId }, visitor())),
        playback: await errorCode(call(procedures.playback, { ...played, version: 1 }, visitor())),
        timeline: await errorCode(
          call(procedures.matchTimeline, { ...played, version: REPLAY_TIMELINE_TRIM }, visitor()),
        ),
      }
    }

    expect(await answers()).toEqual({
      isListed: true,
      match: 'null',
      file: 'null',
      playback: 'null',
      timeline: 'null',
    })

    await database.sql`DELETE FROM replays.match_uploads WHERE match_id = ${matchId}`

    expect(await answers()).toEqual({
      isListed: false,
      match: 'NOT_FOUND',
      file: 'NOT_FOUND',
      playback: 'NOT_FOUND',
      timeline: 'NOT_FOUND',
    })
  })

  test('timeline answers NOT_FOUND for another build or trim, and a match without one has no path', async () => {
    const matchId = await insightMatch()

    for (const input of [
      { id: matchId, build: 'dev-0', version: REPLAY_TIMELINE_TRIM },
      { id: matchId, build: 'dev-1', version: REPLAY_TIMELINE_TRIM - 1 },
    ]) {
      expect(await errorCode(call(procedures.matchTimeline, input, visitor()))).toBe('NOT_FOUND')
    }

    await database.sql`UPDATE replays.matches SET has_timeline = false WHERE id = ${matchId}`

    expect((await call(procedures.match, { id: matchId }, visitor())).timelinePath).toBeNull()

    const input = { id: matchId, build: 'dev-1', version: REPLAY_TIMELINE_TRIM }

    expect(await errorCode(call(procedures.matchTimeline, input, visitor()))).toBe('NOT_FOUND')
  })

  test('mine lists the visitor’s uploads with their state', async () => {
    const { account, sessionToken } = await signIn()

    await verify(account.id, ++brawlhallaIds)
    await call(procedures.upload, { files: [replayFile()] }, visitor(sessionToken))

    const mine = await call(procedures.mine, undefined, visitor(sessionToken))

    expect(mine.replays).toHaveLength(1)
    expect(mine.replays[0]).toMatchObject({ status: 'waiting', rejection: null, matchId: null })
  })

  test('while replays are closed, only operators see them, and access says so', async () => {
    const matchId = await parsedMatch()
    const operator = await signIn()
    const visitorSession = (await signIn()).sessionToken

    const closed = createInternalProcedures({
      database,
      logger: silentLogger,
      apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
      replays: { files: objectStore, art: null, operatorAccountIds: [operator.account.id], isOpen: false },
    })

    expect(await call(closed.access, undefined, visitor(visitorSession))).toEqual({
      isOpen: false,
      canSee: false,
      canUpload: false,
    })

    // the operator has no Steam link here, and may upload all the same
    expect(await call(closed.access, undefined, visitor(operator.sessionToken))).toEqual({
      isOpen: false,
      canSee: true,
      canUpload: true,
    })

    expect(await errorCode(call(closed.match, { id: matchId }, visitor(visitorSession)))).toBe('NOT_FOUND')

    const playable = { id: await insightMatch(), build: 'dev-1', version: 1 }

    expect(await errorCode(call(closed.playback, playable, visitor(visitorSession)))).toBe('NOT_FOUND')

    expect((await call(closed.playback, playable, visitor(operator.sessionToken))).headers).toEqual({
      'x-replays-open': 'false',
    })

    const fullTimeline = { ...playable, version: REPLAY_TIMELINE_TRIM }

    expect(await errorCode(call(closed.matchTimeline, fullTimeline, visitor(visitorSession)))).toBe('NOT_FOUND')

    expect((await call(closed.matchTimeline, fullTimeline, visitor(operator.sessionToken))).headers).toEqual({
      'x-replays-open': 'false',
    })

    expect(await errorCode(call(closed.playerMatches, { brawlhallaId: 1002 }, visitor()))).toBe('NOT_FOUND')
    expect(await errorCode(call(closed.mine, undefined, visitor(visitorSession)))).toBe('FORBIDDEN')
    expect(await errorCode(call(closed.myOlderMatches, {}, visitor(visitorSession)))).toBe('FORBIDDEN')
    expect((await call(closed.match, { id: matchId }, visitor(operator.sessionToken))).id).toBe(matchId)
  })

  test('access says who may upload: anyone signed in, while the replays are open to them', async () => {
    const { sessionToken } = await signIn()
    const operator = await signIn()

    const canUpload = async (isOpen: boolean, token?: string) => {
      const { access } = createInternalProcedures({
        database,
        logger: silentLogger,
        apiKeys: { admitClient: async () => ({ outcome: 'admitted' }), usageReaders: [] },
        replays: { files: objectStore, art: null, operatorAccountIds: [operator.account.id], isOpen },
      })

      return (await call(access, undefined, visitor(token))).canUpload
    }

    expect(await canUpload(true, sessionToken)).toBe(true)
    expect(await canUpload(true, operator.sessionToken)).toBe(true)
    expect(await canUpload(true)).toBe(false)
    expect(await canUpload(false, sessionToken)).toBe(false)
    expect(await canUpload(false, operator.sessionToken)).toBe(true)
  })
})

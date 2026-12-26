import type { Accounts } from '@brawltome/accounts'
import { createPostgresAccounts } from '@brawltome/accounts'
import type { MyMatchesContract } from '@brawltome/contracts'
import {
  lastSkinsInputSchema,
  lastSkinsSchema,
  matchDetailSchema,
  matchIdSchema,
  matchListInputSchema,
  myMatchesSchema,
  myReplaysSchema,
  olderMatchesSchema,
  playerMatchesInputSchema,
  playerMatchesSchema,
  recentMatchesInputSchema,
  recentMatchesSchema,
  replayAccessSchema,
  replayUploadInputSchema,
  replayUploadResultSchema,
} from '@brawltome/contracts'
import { internalProcedure } from '@brawltome/foundation'
import { ORPCError } from '@orpc/server'
import { z } from 'zod'
import type { ObjectStore } from '../domain/object-store'
import { readLastSkins } from '../last-skins'
import { createMapPictures } from '../map-picture'
import type { MatchRecord } from '../match-lists'
import { listPlayerMatches, listRecentMatches, readMatchRecord } from '../match-lists'
import { readMatchTimeline } from '../match-timeline'
import { hasOlderMatches, listOlderMatches } from '../older-matches'
import { readPlaybackFor } from '../playback'
import { getMatch, getReplayFile, listMyReplays } from '../reads'
import { uploadReplays } from '../upload'
import type { ReplaysRuntime } from './runtime'

// not `replays`, which is the public api's area
const tags = ['matches']

const buildSchema = z.string().min(1).max(64)

// a timeline file's address carries the build it was parsed with and the version of its trim
const timelineFileInputSchema = z.object({
  id: matchIdSchema,
  build: buildSchema,
  version: z.coerce.number().pipe(z.number().int().min(0).max(1000)),
})

// the site lets nothing keep a timeline while replays are closed, and a visitor's browser once they're open
const timelineFileOutputSchema = z.object({
  headers: z.object({ 'x-replays-open': z.enum(['true', 'false']) }),
  body: z.file(),
})

export function createInternalProcedures(runtime: ReplaysRuntime) {
  const { accounts } = createPostgresAccounts(runtime.database)
  const { files, art, operatorAccountIds, isOpen } = runtime.replays
  const operators = new Set(operatorAccountIds)
  const artStore = art?.store ?? null
  const artHosts = art?.hosts ?? null
  const { logger } = runtime

  const mapPictures = createMapPictures({
    sql: runtime.database.sql,
    artStore,
    artBaseUrl: artHosts?.files ?? null,
    logger,
  })

  const lists = { sql: runtime.database.sql, mapPictures }

  // until replays open to everyone, only operators see anything; to others the pages don't exist yet
  async function canSee(sessionToken: string | undefined): Promise<boolean> {
    if (isOpen) {
      return true
    }

    const authentication = await accounts.authenticate(sessionToken ?? null)

    return authentication.status !== 'anonymous' && operators.has(authentication.account.id)
  }

  // the same rule the upload itself applies
  async function canUpload(sessionToken: string | undefined): Promise<boolean> {
    const authentication = await accounts.authenticate(sessionToken ?? null)

    if (authentication.status === 'anonymous') {
      return false
    }

    if (operators.has(authentication.account.id)) {
      return true
    }

    return hasVerifiedPlayer(accounts, authentication.account.id)
  }

  async function requireSight(sessionToken: string | undefined, code: 'NOT_FOUND' | 'FORBIDDEN'): Promise<void> {
    if (!(await canSee(sessionToken))) {
      throw new ORPCError(code)
    }
  }

  function objectStore(): ObjectStore {
    if (!files) {
      throw new Error('replays need an object store, and this process has none')
    }

    return files
  }

  const upload = internalProcedure
    .route({ method: 'POST', path: '/me/replays', operationId: 'replays.upload', summary: 'Upload replays', tags })
    .input(replayUploadInputSchema)
    .output(replayUploadResultSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await requireSight(context.visitorSessionToken, 'FORBIDDEN')

      const isOperator = operators.has(account.id)

      if (!isOperator && !(await hasVerifiedPlayer(accounts, account.id))) {
        throw new ORPCError('FORBIDDEN', {
          message: 'Link your Brawlhalla account with Steam before uploading replays',
        })
      }

      const outcomes = await uploadReplays(
        { database: runtime.database, objectStore: objectStore(), artStore, accounts, logger },
        { accountId: account.id, isOperator, files: input.files, lastModifiedMs: input.lastModifiedMs },
      )

      return { outcomes }
    })

  const match = internalProcedure
    .route({ method: 'GET', path: '/matches/{id}', operationId: 'replays.match', summary: 'Match', tags })
    .input(z.object({ id: matchIdSchema }))
    .output(matchDetailSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      const found = await getMatch(
        { database: runtime.database, objectStore: objectStore(), artStore, artHosts, mapPictures, logger },
        input.id,
      )

      if (!found) {
        throw new ORPCError('NOT_FOUND')
      }

      return found
    })

  const playerMatches = internalProcedure
    .route({
      method: 'GET',
      path: '/players/{brawlhallaId}/matches',
      operationId: 'replays.playerMatches',
      summary: 'A player’s matches',
      tags,
    })
    .input(playerMatchesInputSchema)
    .output(playerMatchesSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      return listPlayerMatches(lists, input.brawlhallaId, input)
    })

  const lastSkins = internalProcedure
    .route({ method: 'GET', path: '/last-skins', operationId: 'replays.lastSkins', summary: 'Skins worn last', tags })
    .input(lastSkinsInputSchema)
    .output(lastSkinsSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      return { skins: await readLastSkins(runtime.database.sql, input.ids) }
    })

  const recentMatches = internalProcedure
    .route({ method: 'GET', path: '/matches', operationId: 'replays.recentMatches', summary: 'Recent matches', tags })
    .input(recentMatchesInputSchema)
    .output(recentMatchesSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      return listRecentMatches(lists, input)
    })

  // the matches of the visitor's verified player, whoever uploaded them; an operator without one has none
  const myMatches = internalProcedure
    .route({ method: 'GET', path: '/me/matches', operationId: 'replays.myMatches', summary: 'Your matches', tags })
    .input(matchListInputSchema)
    .output(myMatchesSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await requireSight(context.visitorSessionToken, 'FORBIDDEN')

      const { primaryPlayer } = await accounts.getPrimaryPlayerVerificationState(account.id)

      if (!primaryPlayer) {
        return { player: null, record: emptyRecord, matches: [], nextCursor: null }
      }

      const { sql } = runtime.database
      const { brawlhallaId } = primaryPlayer
      const { cursor, queue, q } = input
      const isSearch = q !== undefined && q.length > 0

      // the record covers every match whatever was asked for, and what a search found is counted beyond the page, so
      // only the first page carries them
      const [record, found, page] = await Promise.all([
        cursor ? null : readMatchRecord(sql, brawlhallaId),
        cursor || !isSearch ? null : readMatchRecord(sql, brawlhallaId, { queue, q }),
        listPlayerMatches(lists, brawlhallaId, input),
      ])

      const player = { brawlhallaId, name: primaryPlayer.name }

      return { player, record, ...(found ? { found: tallyOf(found) } : {}), ...page }
    })

  const replayFile = internalProcedure
    .route({
      method: 'GET',
      path: '/matches/{id}/replay',
      operationId: 'replays.replayFile',
      summary: 'Replay file',
      tags,
    })
    .input(z.object({ id: matchIdSchema }))
    .output(z.file())
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      const file = await getReplayFile({ database: runtime.database, objectStore: objectStore() }, input.id)

      if (file === null) {
        throw new ORPCError('NOT_FOUND')
      }

      if (file === 'gone') {
        throw new ORPCError('GONE', { status: 410, message: 'This replay’s patch is no longer kept' })
      }

      return new File([new Uint8Array(file.bytes)], file.fileName, { type: 'application/octet-stream' })
    })

  const playback = internalProcedure
    .route({
      method: 'GET',
      path: '/matches/{id}/playback/{build}/{version}',
      operationId: 'replays.playback',
      summary: 'Playback timeline',
      tags,
      outputStructure: 'detailed',
    })
    .input(timelineFileInputSchema)
    .output(timelineFileOutputSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      const bytes = await readPlaybackFor({ database: runtime.database, objectStore: objectStore() }, input.id, {
        build: input.build,
        version: input.version,
      })

      if (!bytes) {
        throw new ORPCError('NOT_FOUND')
      }

      const body = new File([new Uint8Array(bytes)], `${input.build}.json.gz`, { type: 'application/gzip' })

      return { headers: { 'x-replays-open': isOpen ? 'true' : 'false' }, body } as const
    })

  const matchTimeline = internalProcedure
    .route({
      method: 'GET',
      path: '/matches/{id}/timeline/{build}/{version}',
      operationId: 'replays.matchTimeline',
      summary: 'Match timeline',
      tags,
      outputStructure: 'detailed',
    })
    .input(timelineFileInputSchema)
    .output(timelineFileOutputSchema)
    .handler(async ({ context, input }) => {
      await requireSight(context.visitorSessionToken, 'NOT_FOUND')

      const bytes = await readMatchTimeline(
        { database: runtime.database, objectStore: objectStore(), logger },
        input.id,
        {
          build: input.build,
          trim: input.version,
        },
      )

      if (!bytes) {
        throw new ORPCError('NOT_FOUND')
      }

      const body = new File([new Uint8Array(bytes)], `${input.build}.json.gz`, { type: 'application/gzip' })

      return { headers: { 'x-replays-open': isOpen ? 'true' : 'false' }, body } as const
    })

  const mine = internalProcedure
    .route({ method: 'GET', path: '/me/replays', operationId: 'replays.mine', summary: 'Your uploads', tags })
    .output(myReplaysSchema)
    .handler(async ({ context }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await requireSight(context.visitorSessionToken, 'FORBIDDEN')

      const [replays, hasOlder] = await Promise.all([
        listMyReplays(runtime.database.sql, account.id),
        hasOlderMatches(runtime.database.sql, account.id),
      ])

      return hasOlder ? { replays, hasOlderMatches: true } : { replays }
    })

  // the matches the visitor uploaded that name no player's id, so no other list has them
  const myOlderMatches = internalProcedure
    .route({
      method: 'GET',
      path: '/me/replays/older',
      operationId: 'replays.myOlderMatches',
      summary: 'Your older replays',
      tags,
    })
    .input(matchListInputSchema)
    .output(olderMatchesSchema)
    .handler(async ({ context, input }) => {
      const account = await requireAccount(accounts, context.visitorSessionToken)

      await requireSight(context.visitorSessionToken, 'FORBIDDEN')

      return listOlderMatches(lists, account.id, input)
    })

  const access = internalProcedure
    .route({ method: 'GET', path: '/me/replays/access', operationId: 'replays.access', summary: 'Replay access', tags })
    .output(replayAccessSchema)
    .handler(async ({ context }) => {
      const sessionToken = context.visitorSessionToken
      const isVisible = await canSee(sessionToken)

      return { isOpen, canSee: isVisible, canUpload: isVisible && (await canUpload(sessionToken)) }
    })

  return {
    access,
    upload,
    match,
    playerMatches,
    lastSkins,
    recentMatches,
    myMatches,
    replayFile,
    playback,
    matchTimeline,
    mine,
    myOlderMatches,
  }
}

const emptyRecord = { games: 0, wins: 0, draws: 0, unranked: 0, lastParsedAt: null, legends: [] }

function tallyOf({ games, wins, draws, unranked }: MatchRecord): NonNullable<MyMatchesContract['found']> {
  return { games, wins, draws, unranked }
}

async function requireAccount(accounts: Accounts, sessionToken: string | undefined) {
  const authentication = await accounts.authenticate(sessionToken ?? null)

  if (authentication.status === 'anonymous') {
    throw new ORPCError('UNAUTHORIZED')
  }

  return authentication.account
}

async function hasVerifiedPlayer(accounts: Accounts, accountId: string): Promise<boolean> {
  const { primaryPlayer } = await accounts.getPrimaryPlayerVerificationState(accountId)

  return primaryPlayer !== null
}

import {
  replayArtSchema,
  replayDataSchema,
  replayParseIdSchema,
  replayParseInputSchema,
  replayParseSchema,
  replayTimelineSchema,
  replayVisibilities,
  replayVisibilityAnswerSchema,
  replayVisibilityInputSchema,
} from '@brawltome/contracts'
import { apiKeySecuritySchemeName, publicProcedure } from '@brawltome/foundation'
import type { ObjectStore } from '@brawltome/replays'
import {
  peekParseArt,
  readExtract,
  readParseArt,
  readPublicParseArt,
  readReplayData,
  readReplayTimeline,
} from '@brawltome/replays'
import { toOpenAPISchema } from '@orpc/openapi'
import type { ORPCErrorConstructorMap } from '@orpc/server'
import { ORPCError, ValidationError } from '@orpc/server'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { z } from 'zod'
import { acceptsGzip } from '../accept-encoding'
import type { ApiClient } from '../clients'
import { authenticateClient } from '../clients'
import { PUBLIC_DAILY_ART_TOTAL, secondsUntilUtcMidnight } from '../limits'
import { describeParse } from '../parse-state'
import type { Parse } from '../parses'
import { findParse, KeyRevokedError } from '../parses'
import type { SubmitRefusal } from '../submit'
import { reviveParse, submitParse } from '../submit'
import { setParseVisibility } from '../visibility'
import type { ReplayApiRuntime } from './runtime'

const tags = ['replay-api']
const keySecurity = [{ [apiKeySecuritySchemeName]: [] }]
const retryAfter = z.object({ retryAfterSeconds: z.number().int().positive() })

const notFound = { status: 404, message: 'You have no parse with this id' }

const invalidId = { status: 400, message: "This isn't a parse id; a parse id is a UUID" }
const invalidVisibility = { status: 400, message: 'The visibility has to be public or private' }

const wrongKeyMessage = "This key isn't known; check that it was copied whole"

const keyErrors = {
  UNAUTHORIZED: { status: 401, message: 'Send your key in the header Authorization: Bearer <key>' },
  KEY_REVOKED: { status: 401, message: 'This key was revoked' },
  RATE_LIMITED: { status: 429, message: 'Too many requests; try again later', data: retryAfter },
}

const publicDailyLimitMessage = 'The daily limit all public keys share is used up; it starts over at midnight UTC'

// an error here would keep a published viewer loading for minutes, and failed tells it at once. nothing is stored, so
// the next day's first read queues the art
const artOverLimit = { state: 'failed' as const, manifestUrl: null, baseUrl: null }

const submitErrors = {
  FILE_TOO_LARGE: { status: 413, message: 'A replay file is at most 2 MiB' },
  NOT_A_REPLAY: { status: 422, message: 'This file is not a Brawlhalla replay' },
  DAILY_LIMIT: {
    status: 429,
    message: 'Your daily limit is used up; it starts over at midnight UTC',
    data: retryAfter,
  },
  TOO_MANY_PENDING: {
    status: 429,
    message: 'Too many of your files wait on their parse; send more once some are done',
  },
}

const notDone = { status: 409, message: 'This parse is not done; ask again once its status is done' }

// the data and the timeline are served as gzip-encoded JSON, which the generated document would call a plain file
function gzippedJsonResponse(schema: z.ZodType, description: string) {
  const [, jsonSchema] = new ZodToJsonSchemaConverter().convert(schema, { strategy: 'output' })

  return {
    description,
    headers: {
      'content-encoding': { schema: { type: 'string' as const, const: 'gzip' } },
      vary: { schema: { type: 'string' as const, const: 'Accept-Encoding' } },
    },
    content: { 'application/json': { schema: toOpenAPISchema(jsonSchema) } },
  }
}

const replayDataResponse = gzippedJsonResponse(replayDataSchema, 'ReplayData as JSON')
const replayTimelineResponse = gzippedJsonResponse(replayTimelineSchema, 'ReplayTimeline as JSON')

const replayUploadBody = {
  required: true,
  content: {
    'multipart/form-data': {
      schema: {
        type: 'object' as const,
        properties: {
          file: { type: 'string' as const, format: 'binary', description: 'The `.replay` file' },
          visibility: {
            type: 'string' as const,
            enum: [...replayVisibilities],
            description:
              '`private` keeps the match off BrawlTome. Left out, a new file is `public` and one you sent before ' +
              'stays as it was',
          },
        },
        required: ['file'],
      },
    },
  },
}

const visibilityBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object' as const,
        properties: { visibility: { type: 'string' as const, enum: [...replayVisibilities] } },
        required: ['visibility'],
      },
      example: { visibility: 'private' },
    },
  },
}

const gzippedJsonOutput = z.object({
  headers: z.object({ vary: z.literal('Accept-Encoding'), 'content-encoding': z.literal('gzip').optional() }),
  body: z.file(),
})

// what the sites we invite call with their key, server to server
export function createReplayApiProcedures(runtime: ReplayApiRuntime) {
  const { database, replays, replayApi } = runtime

  function objectStore(): ObjectStore {
    if (!replays.files) {
      throw new Error('replay-api needs an object store, and this process has none')
    }

    return replays.files
  }

  // a process without an art bucket draws nothing, and then every parse reads as having no art
  const artDeps = {
    database,
    artStore: replays.art?.store ?? null,
    artHosts: replays.art?.hosts ?? null,
  }

  // a done parse carries its art once somebody asked for it. reading the parse asks for nothing: a site polls every
  // parse it sent, and watches few of them
  async function readParse(client: ApiClient, sent: Parse) {
    const { digest } = sent
    let state = await readExtract(database.sql, digest)

    if (state.status === 'gone') {
      await reviveParse(database, client, digest)
      // read again whatever came of it, since another request may have queued the file first
      state = await readExtract(database.sql, digest)
    }

    const art = state.status === 'done' ? await peekParseArt(artDeps, digest) : null

    return describeParse(sent, state, art)
  }

  // every request of a client counts against the burst budget its key carries, reads included
  const keyedProcedure = publicProcedure
    .$route({ spec: (operation) => ({ ...operation, security: keySecurity }) })
    .errors(keyErrors)
    .use(async ({ context, next, errors }) => {
      const authentication = await authenticateClient(database.sql, context.apiKey)

      if (authentication.status === 'revoked') {
        throw errors.KEY_REVOKED()
      }

      if (authentication.status === 'unknown') {
        throw context.apiKey ? errors.UNAUTHORIZED({ message: wrongKeyMessage }) : errors.UNAUTHORIZED()
      }

      const { id, requestLimitPerWindow } = authentication.client
      const admission = await replayApi.admitApiClient({ clientId: id, requestLimitPerWindow })

      if (admission.outcome === 'rate-limited') {
        throw errors.RATE_LIMITED({ data: { retryAfterSeconds: admission.retryAfterSeconds } })
      }

      try {
        return await next({ context: { client: authentication.client } })
      } catch (error) {
        throw error instanceof KeyRevokedError ? errors.KEY_REVOKED() : error
      }
    })

  // oRPC checks the input where .input() is called, after these middlewares, so its 400 for a bad id is caught here,
  // after the key. the middleware has to stay before .input()
  const parseIdProcedure = keyedProcedure.errors({ INVALID_ID: invalidId }).use(async ({ next, errors }) => {
    try {
      return await next()
    } catch (error) {
      throw isInputError(error, 'id') ? errors.INVALID_ID() : error
    }
  })

  const submit = keyedProcedure
    .errors({ ...submitErrors, INVALID_VISIBILITY: invalidVisibility })
    .use(async ({ next, errors }) => {
      try {
        return await next()
      } catch (error) {
        throw isInputError(error, 'visibility') ? errors.INVALID_VISIBILITY() : error
      }
    })
    .route({
      method: 'POST',
      path: '/replay-api/parses',
      operationId: 'replayApi.submit',
      summary: 'Upload a replay',
      description: 'Multipart form, field `file`, at most 2 MiB. Answers with the parse, usually `queued`.',
      tags,
      // the file only arrives as a form; the generated document would offer JSON too
      spec: (operation) => ({ ...operation, security: keySecurity, requestBody: replayUploadBody }),
    })
    .input(replayParseInputSchema)
    .output(replayParseSchema)
    .handler(async ({ context, input, errors }) => {
      const deps = { database, objectStore: objectStore() }
      const outcome = await submitParse(deps, context.client, input.file, input.visibility)

      if ('refusal' in outcome) {
        throw refusalError(errors, outcome.refusal)
      }

      return readParse(context.client, outcome.parse)
    })

  const parse = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}',
      operationId: 'replayApi.parse',
      summary: 'Get a parse',
      description:
        'Poll until `status` is `done`, `failed` or `expired`. `expired`: the data is deleted; upload the file ' +
        'again.',
      tags,
    })
    .errors({ NOT_FOUND: notFound })
    .input(replayParseIdSchema)
    .output(replayParseSchema)
    .handler(async ({ context, input, errors }) => {
      const sent = await findParse(database.sql, context.client.id, input.id)

      if (!sent) {
        throw errors.NOT_FOUND()
      }

      return readParse(context.client, sent)
    })

  const setVisibility = parseIdProcedure
    .errors({ NOT_FOUND: notFound, INVALID_VISIBILITY: invalidVisibility })
    .use(async ({ next, errors }) => {
      try {
        return await next()
      } catch (error) {
        throw isInputError(error, 'visibility') ? errors.INVALID_VISIBILITY() : error
      }
    })
    .route({
      method: 'PATCH',
      path: '/replay-api/parses/{id}',
      operationId: 'replayApi.setVisibility',
      summary: 'Hide or show a replay',
      description:
        '`private` takes the match off BrawlTome, `public` puts a ranked one back. Works for any replay you ever ' +
        "sent, and doesn't count as an upload.",
      tags,
      spec: (operation) => ({ ...operation, security: keySecurity, requestBody: visibilityBody }),
    })
    .input(replayVisibilityInputSchema)
    .output(replayVisibilityAnswerSchema)
    .handler(async ({ context, input, errors }) => {
      const parse = await setParseVisibility(database, context.client, input.id, input.visibility)

      if (!parse) {
        throw errors.NOT_FOUND()
      }

      return { id: parse.id, visibility: parse.visibility }
    })

  const data = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}/data',
      operationId: 'replayApi.data',
      summary: 'Get the parsed replay',
      description:
        "The match, its result and each player's stats. Gzipped with `Accept-Encoding: gzip`: about 50 KB for a " +
        "1v1, 100 KB for a 2v2. Version 1 only adds fields; ignore ones you don't know.",
      tags,
      outputStructure: 'detailed',
      spec: (operation) => ({
        ...operation,
        security: keySecurity,
        responses: { ...operation.responses, 200: replayDataResponse },
      }),
    })
    .errors({ NOT_FOUND: notFound, NOT_DONE: notDone })
    .input(replayParseIdSchema)
    .output(gzippedJsonOutput)
    .handler(async ({ context, input, errors }) => {
      const sent = await findParse(database.sql, context.client.id, input.id)

      if (!sent) {
        throw errors.NOT_FOUND()
      }

      const gzipped = await readReplayData({ database, objectStore: objectStore() }, sent.digest)

      if (!gzipped) {
        throw errors.NOT_DONE()
      }

      return gzippedJsonBody(gzipped, input.id, context.acceptEncoding)
    })

  const timeline = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}/timeline',
      operationId: 'replayApi.timeline',
      summary: 'Get the full timeline',
      description:
        'Every step of the players and game objects. Gzipped with `Accept-Encoding: gzip`: about 200 KB for a ' +
        '2.5-minute 1v1, 400 KB for a 2v2, six to seven times that without. Version 1 only adds fields; ignore ' +
        "ones you don't know.",
      tags,
      outputStructure: 'detailed',
      spec: (operation) => ({
        ...operation,
        security: keySecurity,
        responses: { ...operation.responses, 200: replayTimelineResponse },
      }),
    })
    .errors({
      NOT_FOUND: notFound,
      NOT_DONE: notDone,
      NO_TIMELINE: { status: 404, message: 'This replay has no timeline: the game records none for a custom room' },
    })
    .input(replayParseIdSchema)
    .output(gzippedJsonOutput)
    .handler(async ({ context, input, errors }) => {
      const sent = await findParse(database.sql, context.client.id, input.id)

      if (!sent) {
        throw errors.NOT_FOUND()
      }

      const read = await readReplayTimeline(
        { database, objectStore: objectStore(), logger: runtime.logger },
        sent.digest,
      )

      if (read.status === 'not-done') {
        throw errors.NOT_DONE()
      }

      if (read.status === 'no-timeline') {
        throw errors.NO_TIMELINE()
      }

      return gzippedJsonBody(read.gzipped, input.id, context.acceptEncoding)
    })

  const art = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}/art',
      operationId: 'replayApi.art',
      summary: 'Get the art of a parse',
      description:
        'The legend and map art of the match. The first call starts the drawing; poll while `state` is `queued`.',
      tags,
    })
    .errors({ NOT_FOUND: notFound, NOT_DONE: notDone })
    .input(replayParseIdSchema)
    .output(replayArtSchema)
    .handler(async ({ context, input, errors }) => {
      const sent = await findParse(database.sql, context.client.id, input.id)

      if (!sent) {
        throw errors.NOT_FOUND()
      }

      const state = await readExtract(database.sql, sent.digest)

      if (state.status !== 'done') {
        throw errors.NOT_DONE()
      }

      const art = context.client.isPublic
        ? await readPublicParseArt(artDeps, sent.digest, PUBLIC_DAILY_ART_TOTAL)
        : await readParseArt(artDeps, sent.digest)

      if (art === 'not-done') {
        throw errors.NOT_DONE()
      }

      return art === 'total-used-up' ? artOverLimit : art
    })

  return { submit, parse, setVisibility, data, timeline, art }
}

// kept gzipped, so it goes out as it is to a caller that takes gzip and unpacked to one that doesn't
function gzippedJsonBody(gzipped: Uint8Array, parseId: string, acceptEncoding: string | undefined) {
  const isGzipped = acceptsGzip(acceptEncoding)
  const bytes = isGzipped ? gzipped : Bun.gunzipSync(new Uint8Array(gzipped))
  const body = new File([new Uint8Array(bytes)], `${parseId}.json`, { type: 'application/json' })

  if (!isGzipped) {
    return { headers: { vary: 'Accept-Encoding' }, body } as const
  }

  return { headers: { vary: 'Accept-Encoding', 'content-encoding': 'gzip' }, body } as const
}

// the error oRPC throws when the input doesn't match its schema, and whether this field is why
function isInputError(error: unknown, field: 'id' | 'visibility'): boolean {
  if (!(error instanceof ORPCError) || error.code !== 'BAD_REQUEST' || !(error.cause instanceof ValidationError)) {
    return false
  }

  return error.cause.issues.some((issue) => issue.path?.[0] === field)
}

function untilMidnight() {
  return { retryAfterSeconds: secondsUntilUtcMidnight(new Date()) }
}

function refusalError(errors: ORPCErrorConstructorMap<typeof submitErrors>, refusal: SubmitRefusal): Error {
  switch (refusal) {
    case 'file-too-large':
      return errors.FILE_TOO_LARGE()
    case 'not-a-replay':
      return errors.NOT_A_REPLAY()
    case 'daily-limit':
      return errors.DAILY_LIMIT({ data: untilMidnight() })
    case 'public-daily-limit':
      return errors.DAILY_LIMIT({ message: publicDailyLimitMessage, data: untilMidnight() })
    case 'too-many-pending':
      return errors.TOO_MANY_PENDING()
  }
}

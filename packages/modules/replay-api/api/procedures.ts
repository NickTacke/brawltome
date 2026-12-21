import {
  replayArtSchema,
  replayDataSchema,
  replayParseIdSchema,
  replayParseInputSchema,
  replayParseSchema,
  replayTimelineSchema,
} from '@brawltome/contracts'
import type { ModuleRuntime, ObjectStore } from '@brawltome/foundation'
import { apiKeySecuritySchemeName, publicProcedure } from '@brawltome/foundation'
import { readExtract, readParseArt, readReplayData, readReplayTimeline } from '@brawltome/replays'
import { toOpenAPISchema } from '@orpc/openapi'
import type { ORPCErrorConstructorMap } from '@orpc/server'
import { ORPCError, ValidationError } from '@orpc/server'
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4'
import { z } from 'zod'
import { acceptsGzip } from '../accept-encoding'
import { authenticateClient } from '../clients'
import { secondsUntilUtcMidnight } from '../limits'
import { describeParse } from '../parse-state'
import { findParseDigest } from '../parses'
import type { SubmitRefusal } from '../submit'
import { submitParse } from '../submit'

const tags = ['replay-api']
const keySecurity = [{ [apiKeySecuritySchemeName]: [] }]
const retryAfter = z.object({ retryAfterSeconds: z.number().int().positive() })

const notFound = { status: 404, message: 'You have no parse with this id' }

const invalidId = { status: 400, message: "This isn't a parse id; a parse id is a UUID" }

const wrongKeyMessage = "This key isn't known; check that it was copied whole"

const keyErrors = {
  UNAUTHORIZED: { status: 401, message: 'Send your key in the header Authorization: Bearer <key>' },
  KEY_REVOKED: { status: 401, message: 'This key was revoked' },
  RATE_LIMITED: { status: 429, message: 'Too many requests; try again later', data: retryAfter },
}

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
        properties: { file: { type: 'string' as const, format: 'binary', description: 'The `.replay` file' } },
        required: ['file'],
      },
    },
  },
}

const gzippedJsonOutput = z.object({
  headers: z.object({ vary: z.literal('Accept-Encoding'), 'content-encoding': z.literal('gzip').optional() }),
  body: z.file(),
})

// what the sites we invite call with their key, server to server
export function createReplayApiProcedures(runtime: ModuleRuntime) {
  const { database, admitApiClient } = runtime

  if (!admitApiClient) {
    throw new Error('replay-api needs admitApiClient on the module runtime')
  }

  function objectStore(): ObjectStore {
    if (!runtime.objectStore) {
      throw new Error('replay-api needs an object store, and this process has none')
    }

    return runtime.objectStore
  }

  // a process without an art bucket draws nothing, and then every parse reads as having no art
  const artDeps = {
    database,
    artStore: runtime.replayArt?.store ?? null,
    artBaseUrl: runtime.replayArt?.baseUrl ?? null,
  }

  // a done parse carries its art, and reading it queues the export of a match nobody asked art of yet
  async function readParse(parseId: string, digest: string) {
    const state = await readExtract(database.sql, digest)
    const art = state.status === 'done' ? await readParseArt(artDeps, digest) : null

    return describeParse(parseId, state, art)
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
      const admission = await admitApiClient({ clientId: id, requestLimitPerWindow })

      if (admission.outcome === 'rate-limited') {
        throw errors.RATE_LIMITED({ data: { retryAfterSeconds: admission.retryAfterSeconds } })
      }

      return next({ context: { client: authentication.client } })
    })

  // oRPC checks the input where .input() is called, after these middlewares, so its 400 for a bad id is caught here,
  // after the key. the middleware has to stay before .input()
  const parseIdProcedure = keyedProcedure.errors({ INVALID_ID: invalidId }).use(async ({ next, errors }) => {
    try {
      return await next()
    } catch (error) {
      throw isInputError(error) ? errors.INVALID_ID() : error
    }
  })

  const submit = keyedProcedure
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
    .errors(submitErrors)
    .input(replayParseInputSchema)
    .output(replayParseSchema)
    .handler(async ({ context, input, errors }) => {
      const outcome = await submitParse({ database, objectStore: objectStore() }, context.client, input.file)

      if ('refusal' in outcome) {
        throw refusalError(errors, outcome.refusal)
      }

      return readParse(outcome.parseId, outcome.digest)
    })

  const parse = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}',
      operationId: 'replayApi.parse',
      summary: 'Get a parse',
      description:
        '`expired`: the data is deleted; upload the file again to parse it again. A `done` parse carries `art`, ' +
        'so one call says whether the match can be drawn yet.',
      tags,
    })
    .errors({ NOT_FOUND: notFound })
    .input(replayParseIdSchema)
    .output(replayParseSchema)
    .handler(async ({ context, input, errors }) => {
      const digest = await findParseDigest(database.sql, context.client.id, input.id)

      if (!digest) {
        throw errors.NOT_FOUND()
      }

      return readParse(input.id, digest)
    })

  const data = parseIdProcedure
    .route({
      method: 'GET',
      path: '/replay-api/parses/{id}/data',
      operationId: 'replayApi.data',
      summary: 'Get the parsed replay',
      description:
        'Gzipped when the request has `Accept-Encoding: gzip`: about 50 KB for a 1v1 and 100 KB for a 2v2. ' +
        "Version 1 only adds fields, so ignore fields you don't know.",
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
      const digest = await findParseDigest(database.sql, context.client.id, input.id)

      if (!digest) {
        throw errors.NOT_FOUND()
      }

      const gzipped = await readReplayData({ database, objectStore: objectStore() }, digest)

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
        'Every step of the players and game objects, with the animations and looks they are drawn in. ' +
        'Gzipped when the request has `Accept-Encoding: gzip`: about 180 KB for a 2.5-minute 1v1 and 400 KB for a ' +
        '2v2 as long, six to seven times that without. ' +
        "Version 1 only adds fields, so ignore fields you don't know.",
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
      const digest = await findParseDigest(database.sql, context.client.id, input.id)

      if (!digest) {
        throw errors.NOT_FOUND()
      }

      const read = await readReplayTimeline({ database, objectStore: objectStore(), logger: runtime.logger }, digest)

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
        'Where BrawlTome serves the legend and map art of this match, for a player that draws the timeline. ' +
        'The same as `art` on the parse. A parse has art once its file is a BrawlTome match, which every ranked ' +
        'game is; anything else answers `none`. The export starts when the parse is done, so poll while the ' +
        'state is `queued`. `none` and `failed` are the end of it: neither turns into `ready` on its own, and ' +
        'sending the file again starts no new export.',
      tags,
    })
    .errors({ NOT_FOUND: notFound, NOT_DONE: notDone })
    .input(replayParseIdSchema)
    .output(replayArtSchema)
    .handler(async ({ context, input, errors }) => {
      const digest = await findParseDigest(database.sql, context.client.id, input.id)

      if (!digest) {
        throw errors.NOT_FOUND()
      }

      const state = await readExtract(database.sql, digest)

      if (state.status !== 'done') {
        throw errors.NOT_DONE()
      }

      return readParseArt(artDeps, digest)
    })

  return { submit, parse, data, timeline, art }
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

// the error oRPC throws when the input doesn't match its schema, which on these routes can only be the id
function isInputError(error: unknown): boolean {
  return error instanceof ORPCError && error.code === 'BAD_REQUEST' && error.cause instanceof ValidationError
}

function refusalError(errors: ORPCErrorConstructorMap<typeof submitErrors>, refusal: SubmitRefusal): Error {
  switch (refusal) {
    case 'file-too-large':
      return errors.FILE_TOO_LARGE()
    case 'not-a-replay':
      return errors.NOT_A_REPLAY()
    case 'daily-limit':
      return errors.DAILY_LIMIT({ data: { retryAfterSeconds: secondsUntilUtcMidnight(new Date()) } })
    case 'too-many-pending':
      return errors.TOO_MANY_PENDING()
  }
}

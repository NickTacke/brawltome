import type { z } from 'zod'
import type { RawLegendCount, RawMatch, RawPlacement, RawPlayer, RawPr } from './response-schemas'
import {
  eventLegendsResponseSchema,
  matchesResponseSchema,
  placementsResponseSchema,
  playerResponseSchema,
  powerRankingResponseSchema,
} from './response-schemas'

const defaultBaseUrl = 'https://api.brawltools.com/v2'
const defaultTimeoutMs = 10_000
const defaultRetryAfterSeconds = 60
const placementPageSize = 50
const legendPageSize = 10
const maxIssuesInMessage = 3

export type GameMode = 1 | 2

export class BrawltoolsHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    // a template such as /player/match, never with ids
    public readonly path: string,
  ) {
    super(message)
    this.name = 'BrawltoolsHttpError'
  }
}

export class BrawltoolsRateLimitError extends BrawltoolsHttpError {
  constructor(
    path: string,
    public readonly retryAfterSeconds: number,
  ) {
    super(`brawltools rate limited ${path}, retry in ${retryAfterSeconds} s`, 429, path)
    this.name = 'BrawltoolsRateLimitError'
  }
}

// brawltools never answered: the request failed on the network or timed out
export class BrawltoolsNetworkError extends Error {
  constructor(
    message: string,
    // a template such as /player/match, never with ids
    public readonly path: string,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'BrawltoolsNetworkError'
  }
}

// brawltools answered 200 with a body that isn't the shape the jobs read. asking again would get the same body, so
// retryable tells the queue not to
export class BrawltoolsResponseError extends Error {
  readonly code = 'source_contract_invalid'
  readonly retryable = false

  constructor(
    // a template such as /player/match, never with ids
    public readonly path: string,
    // each names a field and what is wrong with it, never a value from the body
    public readonly issues: string[],
  ) {
    super(`brawltools answered ${path} with an unexpected shape: ${summarizeIssues(issues)}`)
    this.name = 'BrawltoolsResponseError'
  }
}

function summarizeIssues(issues: string[]): string {
  const shown = issues.slice(0, maxIssuesInMessage).join('; ')
  const hiddenCount = issues.length - maxIssuesInMessage

  return hiddenCount > 0 ? `${shown}; and ${hiddenCount} more` : shown
}

// playerMatches[3].scores[1]
function fieldPath(path: PropertyKey[]): string {
  const segments = path.map((key) => (typeof key === 'number' ? `[${key}]` : `.${String(key)}`))

  return segments.join('').replace(/^\./, '') || 'body'
}

function parseBody<Schema extends z.ZodType>(schema: Schema, body: unknown, template: string): z.output<Schema> {
  const parsed = schema.safeParse(body)

  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${fieldPath(issue.path)}: ${issue.message}`)

    throw new BrawltoolsResponseError(template, issues)
  }

  return parsed.data
}

export type BrawltoolsClientOptions = {
  // spends one call of the brawltools source budget, or throws when there is none left
  admit: () => Promise<void>
  baseUrl?: string
  fetch?: (input: string, init: RequestInit) => Promise<Response>
  timeoutMs?: number
}

export type BrawltoolsClient = {
  playerByBrawlhallaId(id: number): Promise<RawPlayer | null>
  powerRanking(playerId: number, mode: GameMode): Promise<RawPr | null>
  placements(playerId: number, mode: GameMode): Promise<RawPlacement[]>
  matches(playerId: number, tournamentId: string): Promise<RawMatch[]>
  eventLegends(playerId: number): Promise<RawLegendCount[]>
}

// brawltools answers the Retry-After header in seconds; a date is accepted too
function readRetryAfterSeconds(header: string | null): number {
  const seconds = Number.parseInt(header ?? '', 10)

  if (Number.isFinite(seconds) && seconds > 0) {
    return seconds
  }

  const dateMs = Date.parse(header ?? '')

  if (Number.isFinite(dateMs) && dateMs > Date.now()) {
    return Math.ceil((dateMs - Date.now()) / 1_000)
  }

  return defaultRetryAfterSeconds
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
}

export function createBrawltoolsClient(options: BrawltoolsClientOptions): BrawltoolsClient {
  const baseUrl = options.baseUrl ?? defaultBaseUrl
  const timeoutMs = options.timeoutMs ?? defaultTimeoutMs
  const send = options.fetch ?? fetch

  function timeoutError(template: string, cause: unknown): BrawltoolsNetworkError {
    return new BrawltoolsNetworkError(`brawltools request timed out after ${timeoutMs} ms: ${template}`, template, {
      cause,
    })
  }

  async function sendRequest(template: string, pathAndQuery: string): Promise<Response> {
    try {
      return await send(`${baseUrl}${pathAndQuery}`, { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) })
    } catch (error) {
      if (isTimeout(error)) {
        throw timeoutError(template, error)
      }

      // bun puts the full url, ids and all, in the error's path, so the original error is not kept as the cause
      throw new BrawltoolsNetworkError(`brawltools request failed: ${template}`, template)
    }
  }

  async function readBody(response: Response, template: string): Promise<unknown> {
    try {
      return await response.json()
    } catch (error) {
      // the timeout signal also aborts the body stream, so a slow body ends up here
      if (isTimeout(error)) {
        throw timeoutError(template, error)
      }

      throw new Error(`brawltools sent invalid json: ${template}`, { cause: error })
    }
  }

  // null means the resource does not exist
  async function request<Schema extends z.ZodType>(
    schema: Schema,
    template: string,
    pathAndQuery: string,
  ): Promise<z.output<Schema> | null> {
    await options.admit()

    const response = await sendRequest(template, pathAndQuery)

    if (response.status === 404) {
      return null
    }

    if (response.status === 429) {
      throw new BrawltoolsRateLimitError(template, readRetryAfterSeconds(response.headers.get('retry-after')))
    }

    if (!response.ok) {
      throw new BrawltoolsHttpError(`brawltools answered ${response.status} for ${template}`, response.status, template)
    }

    const body = await readBody(response, template)

    return parseBody(schema, body, template)
  }

  return {
    async playerByBrawlhallaId(id) {
      const body = await request(playerResponseSchema, '/player/bhId/:id', `/player/bhId/${id}`)

      return body?.player ?? null
    },

    powerRanking(playerId, mode) {
      const query = `playerIds=${playerId}&gameMode=${mode}`

      return request(powerRankingResponseSchema, '/player/pr', `/player/pr?${query}`)
    },

    async placements(playerId, mode) {
      const query = `playerIds=${playerId}&gameMode=${mode}&maxResults=${placementPageSize}`

      const body = await request(placementsResponseSchema, '/player/placement', `/player/placement?${query}`)

      return body?.playerPlacements ?? []
    },

    async matches(playerId, tournamentId) {
      const query = `playerIds=${playerId}&tournamentId=${encodeURIComponent(tournamentId)}`
      const body = await request(matchesResponseSchema, '/player/match', `/player/match?${query}`)

      return body?.playerMatches ?? []
    },

    async eventLegends(playerId) {
      const query = `playerIds=${playerId}&maxResults=${legendPageSize}`
      const body = await request(eventLegendsResponseSchema, '/player/legend', `/player/legend?${query}`)

      return body?.legends ?? []
    },
  }
}

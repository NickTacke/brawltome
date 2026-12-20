import type { Telemetry } from '@brawltome/telemetry'
import type { Caller, RequestQueue } from './request-queue'
import { createBhApiRequestQueue, createBhApiV1RequestQueue } from './request-queue'

export class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs: number,
  ) {
    super(message)
    this.name = 'RateLimitError'
  }
}

import type {
  BhApiPlayerRanked,
  BhApiPlayerStats,
  BhApiSearchResult,
  BhV1Guild,
  BhV1GuildMembers,
  V1Mode,
} from './types'

const BASE_URL = 'https://api.brawlhalla.com'

export class BhApiHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    // Which Brawlhalla source failed, so callers can pause that source while it is unavailable.
    public readonly domain?: BhApiSourceDomain,
  ) {
    super(message)
    this.name = 'BhApiHttpError'
  }
}

// Log paths as bounded templates: no query string (api_key) and no player, clan or page identifiers.
function logPath(path: string): string {
  return path
    .split('?')[0]
    .split('/')
    .map((segment) => (/^\d+$/.test(segment) ? ':id' : segment))
    .join('/')
    .slice(0, 120)
}

const DEFAULT_FETCH_TIMEOUT_MS = 30_000

export type BhApiSourceDomain = 'brawlhalla-v0' | 'brawlhalla-v1'

export interface BhApiClientOptions {
  apiKey: string
  onDemandHeadroom?: number
  baseUrl?: string
  fetchTimeoutMs?: number
  telemetry?: Telemetry
  v0Queue?: RequestQueue
  // V1 has its own limit, so its calls must not spend the V0 key's budget or wait behind V0 calls
  v1Queue?: RequestQueue
  beforeRequest?: (request: { domain: BhApiSourceDomain; path: string }) => Promise<void>
  onRateLimited?: (event: { domain: BhApiSourceDomain; path: string; retryAfterMs: number }) => Promise<void>
}

export interface CallOptions {
  caller?: Caller
  onAttempt?: () => void
}

export class BhApiClient {
  private readonly apiKey: string
  private readonly baseUrl: string
  private readonly v0Queue: RequestQueue
  private readonly v1Queue: RequestQueue
  private readonly fetchTimeoutMs: number
  private readonly telemetry?: Telemetry
  private readonly beforeRequest?: BhApiClientOptions['beforeRequest']
  private readonly onRateLimited?: BhApiClientOptions['onRateLimited']

  constructor(opts: BhApiClientOptions) {
    this.apiKey = opts.apiKey
    this.baseUrl = opts.baseUrl ?? BASE_URL
    this.fetchTimeoutMs = opts.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS
    this.telemetry = opts.telemetry
    this.beforeRequest = opts.beforeRequest
    this.onRateLimited = opts.onRateLimited
    this.v0Queue = opts.v0Queue ?? createBhApiRequestQueue(opts.onDemandHeadroom)
    this.v1Queue = opts.v1Queue ?? createBhApiV1RequestQueue(undefined, opts.onDemandHeadroom)
  }

  async searchBySteamId(steamId: string, opts: CallOptions = {}): Promise<BhApiSearchResult | null> {
    return this.call(`/search?steamid=${encodeURIComponent(steamId)}`, opts)
  }

  async getPlayerStats(id: number, opts: CallOptions = {}): Promise<BhApiPlayerStats | null> {
    return this.call(`/player/${id}/stats`, opts)
  }

  async getPlayerRanked(id: number, opts: CallOptions = {}): Promise<BhApiPlayerRanked | null> {
    return this.call(`/player/${id}/ranked`, opts)
  }

  private async call<T>(endpoint: string, opts: CallOptions): Promise<T | null> {
    const caller: Caller = opts.caller ?? 'background'
    const path = endpoint.split('?')[0]

    await this.acquire(caller, path, 'brawlhalla-v0')

    const separator = endpoint.includes('?') ? '&' : '?'
    const url = `${this.baseUrl}${endpoint}${separator}api_key=${this.apiKey}`

    return this.sendRequest<T>(url, path, endpoint, 'brawlhalla-v0', false, opts.onAttempt)
  }

  private async callV1<T>(endpoint: string, opts: CallOptions): Promise<T | null> {
    const caller: Caller = opts.caller ?? 'background'
    const path = endpoint.split('?')[0]

    await this.acquire(caller, path, 'brawlhalla-v1')

    const url = `${this.baseUrl}/v1${endpoint}`

    return this.sendRequest<T>(url, path, endpoint, 'brawlhalla-v1', true, opts.onAttempt)
  }

  private queueFor(domain: BhApiSourceDomain): RequestQueue {
    return domain === 'brawlhalla-v1' ? this.v1Queue : this.v0Queue
  }

  private async acquire(caller: Caller, path: string, domain: BhApiSourceDomain): Promise<void> {
    const queue = this.queueFor(domain)
    const waitMs = await queue.acquire(caller)

    this.telemetry?.logger.debug('source.queue.acquired', {
      domain,
      path: logPath(path),
      caller,
      waitMs,
      remainingTokens: caller === 'on-demand' ? queue.remainingOnDemand : queue.remainingBackground,
    })
  }

  private async sendRequest<T>(
    url: string,
    path: string,
    endpoint: string,
    domain: BhApiSourceDomain,
    rejectNullPayload = false,
    onAttempt?: () => void,
  ): Promise<T | null> {
    await this.beforeRequest?.({ domain, path })
    onAttempt?.()
    const started = performance.now()
    let outcome: 'succeeded' | 'not_found' | 'rate_limited' | 'failed' = 'failed'

    try {
      const performRequest = () => this.performRequest<T>(url, path, endpoint, domain, rejectNullPayload)

      const result = this.telemetry
        ? await this.telemetry.trace('source.call', { domain }, performRequest)
        : await performRequest()

      outcome = result === null ? 'not_found' : 'succeeded'

      return result
    } catch (error) {
      if (error instanceof RateLimitError) {
        outcome = 'rate_limited'
        try {
          await this.onRateLimited?.({ domain, path, retryAfterMs: error.retryAfterMs })
        } catch (backoffError) {
          this.telemetry?.logger.error('source.backoff.persist_failed', backoffError, { domain })
        }
      }

      throw error
    } finally {
      const labels = { domain, outcome }

      this.telemetry?.metrics.add('source_calls_total', 1, labels)
      this.telemetry?.metrics.observe('source_duration_ms', performance.now() - started, labels)
    }
  }

  private async performRequest<T>(
    url: string,
    path: string,
    endpoint: string,
    domain: BhApiSourceDomain,
    rejectNullPayload: boolean,
  ): Promise<T | null> {
    const logResponse = (
      level: 'info' | 'warn',
      status: number,
      outcome: 'succeeded' | 'not_found' | 'rate_limited' | 'failed',
      durationMs: number,
      extra: Record<string, number | boolean> = {},
    ) =>
      this.telemetry?.logger[level]('source.call.response', {
        domain,
        path: logPath(path),
        status,
        outcome,
        durationMs,
        ...extra,
      })

    const fetchStart = Date.now()
    let res: Response

    try {
      res = await fetch(url, { signal: AbortSignal.timeout(this.fetchTimeoutMs) })
    } catch (error) {
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new Error(`Brawlhalla API timeout for ${endpoint}`, { cause: error })
      }

      throw error
    }

    const fetchMs = Date.now() - fetchStart

    if (res.status === 404) {
      logResponse('info', 404, 'not_found', fetchMs)

      return null
    }

    if (res.status === 429) {
      const retryAfterHeader = res.headers.get('retry-after') ?? ''
      const parsed = Number.parseInt(retryAfterHeader, 10)
      const parsedDateMs = Date.parse(retryAfterHeader)

      const retryAfter =
        Number.isFinite(parsed) && parsed > 0
          ? parsed
          : Number.isFinite(parsedDateMs) && parsedDateMs > Date.now()
            ? Math.ceil((parsedDateMs - Date.now()) / 1000)
            : 5

      const pauseMs = (retryAfter + 1) * 1000

      // The queue should have prevented this; the pause protects the shared upstream quota.
      logResponse('warn', 429, 'rate_limited', fetchMs, { retryAfterSeconds: retryAfter, queuePausedMs: pauseMs })
      this.queueFor(domain).pause(pauseMs)

      throw new RateLimitError(`Brawlhalla API rate limited for ${endpoint}`, pauseMs)
    }

    if (!res.ok) {
      logResponse('warn', res.status, 'failed', fetchMs)
      throw new BhApiHttpError(
        `Brawlhalla API error: ${res.status} ${res.statusText} for ${endpoint}`,
        res.status,
        domain,
      )
    }

    if (fetchMs > 5000) {
      logResponse('info', res.status, 'succeeded', fetchMs, { slow: true })
    }

    let payload: unknown

    try {
      payload = await res.json()
    } catch (error) {
      // AbortSignal.timeout() also aborts the response body stream, so a body-read
      // timeout surfaces here as AbortError/TimeoutError. Report it as a timeout.
      if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
        throw new Error(`Brawlhalla API timeout for ${endpoint}`, { cause: error })
      }

      throw new Error(`Invalid JSON from Brawlhalla API for ${endpoint}`, { cause: error })
    }

    if (rejectNullPayload && payload === null) {
      throw new Error(`Invalid payload from Brawlhalla API for ${endpoint}: expected an object`)
    }

    return payload as T
  }

  getPlayerStatsV1Payload(id: number, mode: V1Mode = 'all', opts: CallOptions = {}): Promise<unknown | null> {
    const modeQuery = mode === 'all' ? '' : `&mode=${mode}`

    return this.callV1<unknown>(`/player/stats?brawlhalla_id=${id}${modeQuery}`, opts)
  }

  getPlayerTeamsV1Payload(id: number, opts: CallOptions = {}): Promise<unknown | null> {
    return this.callV1<unknown>(`/player/teams?brawlhalla_id=${id}`, opts)
  }

  async getGuildStatsV1(guildId: number, opts: CallOptions = {}): Promise<BhV1Guild | null> {
    return this.callV1<BhV1Guild>(`/guild/stats?guild_id=${guildId}`, opts)
  }

  async getGuildMembersV1(guildId: number, opts: CallOptions = {}): Promise<BhV1GuildMembers | null> {
    return this.callV1<BhV1GuildMembers>(`/guild/members?guild_id=${guildId}`, opts)
  }
}

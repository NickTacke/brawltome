import { AsyncLocalStorage } from 'node:async_hooks'
import { randomBytes, randomUUID } from 'node:crypto'
import type { RankedMode } from '@brawltome/game-data/ranked'
import { rankedRegions } from '@brawltome/game-data/ranked'
import type { Context, Span, SpanContext, Tracer } from '@opentelemetry/api'
import { isSpanContextValid, context as otelContext, trace as otelTrace, SpanStatusCode } from '@opentelemetry/api'
import { analyticsDevices, analyticsFeatures, analyticsRoutes } from './analytics-labels'

export { analyticsDevices, analyticsFeatures, analyticsRoutes } from './analytics-labels'

import { otlpSignalUrl } from './otlp'
import type { TelemetryContext, TelemetryIds } from './propagation'
import { formatTraceparent, parseTraceparent, requestContextFromHeaders } from './propagation'

export type { TelemetryContext, TelemetryIds }
export { formatTraceparent, parseTraceparent, requestContextFromHeaders }

export type TelemetryScalar = string | number | boolean
export type TelemetryAttributes = Readonly<Record<string, unknown>>

export type TelemetryRecord = Readonly<{
  schema: 1
  timestamp: string
  service: string
  level: 'debug' | 'info' | 'warn' | 'error'
  event: string
  requestId?: string
  traceId?: string
  spanId?: string
  attributes?: Readonly<Record<string, TelemetryScalar>>
  error?: Readonly<TelemetryError>
}>

export type TelemetryError = { name: string; message: string; code?: string; status?: number }

export interface TelemetrySink {
  export(records: readonly TelemetryRecord[], signal: AbortSignal): Promise<void>
}

export type MetricName =
  | 'http_server_requests_total'
  | 'http_server_duration_ms'
  | 'operation_attempts_total'
  | 'operation_duration_ms'
  | 'operation_claim_duration_ms'
  | 'operation_oldest_pending_age_ms'
  | 'operation_dead_letters'
  | 'operations_pruned_total'
  | 'replay_jobs'
  | 'replay_oldest_pending_age_ms'
  | 'replay_art_oldest_pending_age_ms'
  | 'replay_art_failed_jobs'
  | 'schedule_lateness_ms'
  | 'schedule_materializations_total'
  | 'schedule_missed_windows_total'
  | 'worker_heartbeat_timestamp_seconds'
  | 'worker_planner_failures_total'
  | 'source_calls_total'
  | 'source_duration_ms'
  | 'source_quota_used'
  | 'source_quota_limit'
  | 'refresh_failures_total'
  | 'refresh_requests_total'
  | 'refresh_event_streams_total'
  | 'refresh_event_streams_closed_total'
  | 'refresh_events_delivered_total'
  | 'discord_interactions_total'
  | 'desktop_requests_total'
  | 'desktop_request_duration_ms'
  | 'desktop_lobby_cards_total'
  | 'player_name_verifications_total'
  | 'player_name_verification_backlog'
  | 'freshness_refreshes_total'
  | 'freshness_due_players'
  | 'freshness_planner_skips_total'
  | 'ranked_coverage_refreshes_total'
  | 'ranked_coverage_skips_total'
  | 'ranked_coverage_players'
  | 'ranked_coverage_due_players'
  | 'leaderboard_deep_crawl_pages_total'
  | 'leaderboard_deep_crawl_changed_total'
  | 'analytics_pageviews_total'
  | 'analytics_searches_total'
  | 'analytics_search_latency_ms'
  | 'analytics_search_selections_total'
  | 'analytics_profile_views_total'
  | 'analytics_profile_section_age_total'
  | 'analytics_profile_ranked_source_total'
  | 'analytics_refresh_states_total'
  | 'analytics_refresh_wait_ms'
  | 'analytics_refresh_retries_total'
  | 'analytics_refresh_abandoned_total'
  | 'analytics_web_vitals'
  | 'analytics_client_errors_total'
  | 'analytics_deadends_total'
  | 'analytics_feature_use_total'
  | 'analytics_events_dropped_total'
  | 'search_requests_total'
  | 'ranking_retention_deleted_generations_total'
  | 'ranking_retention_expirable_generations'
  | 'ranking_retention_duration_ms'

export type MetricLabels = Readonly<Record<string, string>>

type MetricKind = 'counter' | 'gauge' | 'histogram'
type MetricDefinition = {
  kind: MetricKind
  help: string
  labels: Readonly<Record<string, readonly string[]>>
  // label keys whose unknown values are counted as 'other' instead of dropping the series
  unknownAsOther?: readonly string[]
  buckets?: readonly number[]
}

type MetricSeries = {
  labels: MetricLabels
  value: number
  count?: number
  sum?: number
  buckets?: number[]
}

export type MetricSnapshot = ReadonlyArray<{
  name: MetricName
  definition: MetricDefinition
  series: readonly MetricSeries[]
}>

const runtime = ['api', 'operations-worker', 'discord'] as const
const method = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'] as const

const route = [
  'orpc',
  'health_live',
  'health_ready',
  'health_serving',
  'metrics',
  'auth',
  'operations',
  'overlay',
  'desktop',
  'events',
  'match_art',
  'other',
] as const

const statusClass = ['1xx', '2xx', '3xx', '4xx', '5xx'] as const

const workClass = [
  'interactive',
  'primary-monitoring',
  'leaderboard',
  'global-statistics',
  'projection',
  'maintenance',
] as const

// the player refresh contract's cohorts and 'none', so alerts can tell the background groups apart
const operationCohort = ['none', 'recently-viewed', 'ranked-coverage'] as const

// the coverage bands of the player module's rankedCoveragePolicy
const rankedCoverageBand = ['2200+', '2000-2199', '1800-1999'] as const

// the deep crawl skips 3v3, like leaderboardDeepCrawlModes in the ranking module
const deepCrawlModes = ['1v1', 'solo2v2', '2v2'] as const satisfies readonly RankedMode[]
const deepCrawlMode = [...deepCrawlModes, 'other'] as const
const deepCrawlRegion = [...rankedRegions, 'other'] as const

const outcome = [
  'succeeded',
  'retry',
  'dead_letter',
  'lease_lost',
  'failed',
  'admitted',
  'rate_limited',
  'deduplicated',
  'not_found',
] as const

const claimOutcome = ['claimed', 'empty'] as const

const sourceDomain = ['brawlhalla-v0', 'brawlhalla-v1', 'brawltools', 'discord', 'steam', 'turnstile', 'api'] as const
const interactionKind = ['command', 'select', 'button'] as const
const command = ['player', 'clan', 'status', 'component', 'unknown'] as const

const failureCategory = [
  'admission_deferred',
  'source_rate_limited',
  'source_timeout',
  'source_unavailable',
  'invalid_payload',
  'dependency',
  'execution',
  'lease_lost',
  'unknown',
] as const

const analyticsSource = ['bar', 'palette'] as const

// the app passes the operation kinds and planner names, because it knows its job contracts and planners
const buildMetricsCatalog = (
  operationKind: readonly string[],
  plannerNames: readonly string[],
): Readonly<Record<MetricName, MetricDefinition>> => ({
  http_server_requests_total: {
    kind: 'counter',
    help: 'Completed HTTP requests',
    labels: { runtime, method, route, status_class: statusClass },
  },
  http_server_duration_ms: {
    kind: 'histogram',
    help: 'HTTP request duration in milliseconds',
    labels: { runtime, method, route, status_class: statusClass },
    buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000],
  },
  operation_attempts_total: {
    kind: 'counter',
    help: 'Durable operation attempts',
    labels: { kind: operationKind, work_class: workClass, outcome, cohort: operationCohort },
  },
  operation_duration_ms: {
    kind: 'histogram',
    help: 'Durable operation attempt duration',
    labels: { kind: operationKind, work_class: workClass, outcome },
    buckets: [10, 50, 100, 250, 500, 1000, 5000, 15000, 60000],
  },
  operation_claim_duration_ms: {
    kind: 'histogram',
    help: 'Time to claim the next durable operation, by whether one was found',
    labels: { outcome: claimOutcome },
    buckets: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000],
  },
  operation_oldest_pending_age_ms: {
    kind: 'gauge',
    help: 'Age of the oldest runnable operation',
    labels: { work_class: workClass },
  },
  operation_dead_letters: {
    kind: 'gauge',
    help: 'Current unresolved durable dead letters',
    labels: {
      work_class: workClass,
      kind: operationKind,
      reason: ['execution', 'admission_rejected'],
      cohort: operationCohort,
    },
  },
  replay_jobs: {
    kind: 'gauge',
    help: 'Replay parse jobs by status',
    labels: { status: ['pending', 'processing', 'completed', 'failed'] },
  },
  replay_oldest_pending_age_ms: { kind: 'gauge', help: 'Age of the oldest replay waiting to be parsed', labels: {} },
  replay_art_oldest_pending_age_ms: {
    kind: 'gauge',
    help: 'Age of the oldest match waiting for its art to be drawn',
    labels: {},
  },
  replay_art_failed_jobs: {
    kind: 'gauge',
    help: 'Art jobs that failed for good in the last day',
    labels: { kind: ['match', 'warm', 'predraw'] },
  },
  operations_pruned_total: {
    kind: 'counter',
    help: 'Succeeded operations deleted after their kind kept them long enough',
    labels: { kind: operationKind },
  },
  schedule_lateness_ms: { kind: 'gauge', help: 'Maximum current schedule lateness', labels: { kind: operationKind } },
  schedule_materializations_total: {
    kind: 'counter',
    help: 'Durable schedule materializations',
    labels: { outcome: ['created', 'idle', 'failed'] },
  },
  schedule_missed_windows_total: {
    kind: 'counter',
    help: 'Missed durable schedule windows',
    labels: { kind: operationKind },
  },
  worker_heartbeat_timestamp_seconds: {
    kind: 'gauge',
    help: 'Last successful worker loop wall-clock timestamp',
    labels: { runtime: ['operations-worker'] },
  },
  worker_planner_failures_total: {
    kind: 'counter',
    help: 'Worker planner passes that threw, so only that planner skipped its tick',
    labels: { planner: [...plannerNames, 'other'] },
    unknownAsOther: ['planner'],
  },
  source_calls_total: { kind: 'counter', help: 'External source calls', labels: { domain: sourceDomain, outcome } },
  source_duration_ms: {
    kind: 'histogram',
    help: 'External source call duration',
    labels: { domain: sourceDomain, outcome },
    buckets: [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000],
  },
  source_quota_used: { kind: 'gauge', help: 'Current source quota units used', labels: { domain: sourceDomain } },
  source_quota_limit: { kind: 'gauge', help: 'Current source quota unit limit', labels: { domain: sourceDomain } },
  refresh_failures_total: {
    kind: 'counter',
    help: 'Refresh failures',
    labels: { kind: operationKind, failure_category: failureCategory },
  },
  refresh_requests_total: {
    kind: 'counter',
    help: 'User-facing interactive refresh request outcomes',
    labels: {
      kind: ['player', 'clan'],
      outcome: [
        'accepted',
        'alreadyRefreshing',
        'notNeeded',
        'verificationRequired',
        'rateLimited',
        'temporarilyUnavailable',
      ],
      source: ['interactive-api', 'discord', 'desktop-api'],
    },
  },
  refresh_event_streams_total: {
    kind: 'counter',
    help: 'Refresh completion event stream requests by outcome',
    labels: { outcome: ['opened', 'rejected_capacity', 'rejected_client', 'draining', 'unavailable'] },
  },
  refresh_event_streams_closed_total: {
    kind: 'counter',
    help: 'Refresh completion event streams closed, by reason',
    labels: { reason: ['settled', 'expired', 'client', 'draining'] },
  },
  refresh_events_delivered_total: {
    kind: 'counter',
    help: 'Refresh completion events written to open streams',
    labels: { event: ['succeeded', 'dead_letter', 'resync'] },
  },
  discord_interactions_total: {
    kind: 'counter',
    help: 'Discord interactions',
    labels: { interaction_kind: interactionKind, command, outcome: ['succeeded', 'failed', 'rejected'] },
  },
  desktop_requests_total: {
    kind: 'counter',
    help: 'Desktop api requests by endpoint and outcome',
    labels: { endpoint: ['lobby'], outcome: ['ok', 'update_required', 'rate_limited', 'invalid', 'failed'] },
  },
  desktop_request_duration_ms: {
    kind: 'histogram',
    help: 'Desktop api request duration in milliseconds',
    labels: { endpoint: ['lobby'] },
    buckets: [5, 10, 25, 50, 100, 250, 500, 1000, 2500],
  },
  desktop_lobby_cards_total: {
    kind: 'counter',
    help: 'Desktop lobby players looked up, by match type and where the card came from',
    labels: { match_type: ['1v1', '2v2'], source: ['profile', 'leaderboard', 'none'] },
  },
  player_name_verifications_total: {
    kind: 'counter',
    help: 'Budget-capped V0 checks of leaderboard and team names',
    labels: { outcome: ['renamed', 'unchanged', 'failed', 'skipped_budget', 'resolved_free'] },
  },
  player_name_verification_backlog: {
    kind: 'gauge',
    help: 'Players whose newer leaderboard or team name awaits V0 verification',
    labels: { tier: ['rename_signal', 'demand', 'team_name', 'other'] },
  },
  freshness_refreshes_total: {
    kind: 'counter',
    help: 'Background V0 refreshes the freshness planner requested for recently viewed players',
    labels: { tier: ['repeat', 'single'], outcome: ['enqueued', 'already_active'] },
  },
  freshness_due_players: {
    kind: 'gauge',
    help: 'Recently viewed players whose full profile is older than the refresh interval',
    labels: { tier: ['repeat', 'single'] },
  },
  leaderboard_deep_crawl_pages_total: {
    kind: 'counter',
    help: 'V1 leaderboard pages the deep crawl read or skipped as malformed',
    labels: { mode: deepCrawlMode, region: deepCrawlRegion, outcome: ['read', 'skipped'] },
    unknownAsOther: ['mode', 'region'],
  },
  leaderboard_deep_crawl_changed_total: {
    kind: 'counter',
    help: 'Names and standings the deep crawl changed',
    labels: { mode: deepCrawlMode, region: deepCrawlRegion, change: ['name', 'standing', 'solo', 'team'] },
    unknownAsOther: ['mode', 'region'],
  },
  freshness_planner_skips_total: {
    kind: 'counter',
    help: 'Freshness planner passes that enqueued nothing',
    labels: { reason: ['budget', 'slots'] },
  },
  ranked_coverage_refreshes_total: {
    kind: 'counter',
    help: 'Ranked-only V0 refreshes the coverage planner requested for high-rated leaderboard players, one call each',
    labels: { band: rankedCoverageBand, outcome: ['enqueued', 'already_active'] },
  },
  ranked_coverage_skips_total: {
    kind: 'counter',
    help: 'Coverage planner passes that enqueued nothing',
    labels: { reason: ['source_paused', 'budget', 'interactive', 'slot_busy', 'nothing_due'] },
  },
  ranked_coverage_players: {
    kind: 'gauge',
    help: 'Players on the 1v1 boards in each coverage band, by the age of their V0 ranked profile',
    labels: { band: rankedCoverageBand, age: ['under_1_day', '1_to_2_days', '2_to_7_days', 'over_7_days', 'missing'] },
  },
  ranked_coverage_due_players: {
    kind: 'gauge',
    help: "Players whose V0 ranked profile is older than their coverage band's refresh interval",
    labels: { band: rankedCoverageBand },
  },
  analytics_pageviews_total: {
    kind: 'counter',
    help: 'Product analytics pageviews',
    labels: { route: analyticsRoutes, device: analyticsDevices },
  },
  analytics_searches_total: {
    kind: 'counter',
    help: 'Product analytics searches',
    labels: { outcome: ['hit', 'miss', 'error'], source: analyticsSource },
  },
  analytics_search_latency_ms: {
    kind: 'histogram',
    help: 'Search latency observed by the browser in milliseconds',
    labels: { source: analyticsSource },
    buckets: [50, 100, 250, 500, 1000, 2500, 5000],
  },
  analytics_search_selections_total: {
    kind: 'counter',
    help: 'Search result selections',
    labels: { via_alias: ['true', 'false'], source: analyticsSource },
  },
  analytics_profile_views_total: {
    kind: 'counter',
    help: 'Profile views by data age',
    labels: { data_age: ['lt_1h', '1h_12h', '12h_7d', 'gt_7d', 'never'] },
  },
  analytics_profile_ranked_source_total: {
    kind: 'counter',
    help: 'Profile views by where the ranked 1v1 numbers came from on first paint',
    labels: { source: ['v0', 'leaderboard', 'none'] },
  },
  analytics_profile_section_age_total: {
    kind: 'counter',
    help: 'Profile views by the age of each section on first paint',
    labels: { section: ['ranked', 'stats'], data_age: ['lt_1h', '1h_12h', '12h_7d', 'gt_7d', 'never'] },
  },
  analytics_refresh_states_total: {
    kind: 'counter',
    help: 'Refresh UI states shown to users',
    labels: {
      state: ['looking_up', 'busy', 'rate_limited', 'gave_up', 'timed_out', 'still_updating', 'verify_failed'],
    },
  },
  analytics_refresh_wait_ms: {
    kind: 'histogram',
    help: 'Time users waited on a refresh in milliseconds',
    labels: {},
    buckets: [1000, 2000, 5000, 10000, 20000, 30000, 60000, 90000],
  },
  analytics_refresh_retries_total: {
    kind: 'counter',
    help: 'Automatic retries per completed refresh cycle',
    labels: {},
  },
  analytics_refresh_abandoned_total: { kind: 'counter', help: 'Refreshes abandoned by users', labels: {} },
  analytics_web_vitals: {
    kind: 'histogram',
    help: 'Web vitals (CLS unitless, others in milliseconds)',
    labels: { name: ['LCP', 'INP', 'CLS', 'TTFB'], route: analyticsRoutes, device: analyticsDevices },
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 100, 200, 500, 800, 1000, 1800, 2500, 4000, 8000],
  },
  analytics_client_errors_total: {
    kind: 'counter',
    help: 'Client-side errors',
    labels: { kind: ['render', 'unhandled', 'rejection'], route: analyticsRoutes },
  },
  analytics_deadends_total: {
    kind: 'counter',
    help: 'User dead ends',
    labels: { kind: ['404', 'player_not_found', 'clan_not_found', 'try_again_clicked'], route: analyticsRoutes },
  },
  analytics_feature_use_total: {
    kind: 'counter',
    help: 'Feature usage',
    labels: { feature: analyticsFeatures },
  },
  analytics_events_dropped_total: {
    kind: 'counter',
    help: 'Analytics events dropped at ingestion',
    labels: { reason: ['invalid', 'too_many', 'rate_limited', 'opted_out', 'bot', 'salt_unavailable'] },
  },
  search_requests_total: {
    kind: 'counter',
    help: 'Search requests served',
    labels: { outcome: ['hit', 'miss'] },
  },
  ranking_retention_deleted_generations_total: {
    kind: 'counter',
    help: 'Expired brawlhalla-v1 leaderboard generations deleted by ranking retention',
    labels: {},
  },
  ranking_retention_expirable_generations: {
    kind: 'gauge',
    help: 'brawlhalla-v1 leaderboard generations still past the retention window after the last run',
    labels: {},
  },
  ranking_retention_duration_ms: {
    kind: 'histogram',
    help: 'Duration of one ranking retention batch, including its lease check and completion',
    labels: {},
    buckets: [100, 250, 500, 1000, 2500, 5000, 10000, 20000, 30000, 60000],
  },
})

const forbiddenAttribute =
  /(?:authorization|cookie|token|secret|password|api[_-]?key|payload|body|headers?|url|ip|useragent|user_agent)/i

// 'skipped' only holds 'ip' by accident; any other name that matches stays dropped, which is the safe side
function isForbiddenAttribute(name: string): boolean {
  const remainder = name.replaceAll(/[A-Z]?[a-z]+/g, (word) => (word.toLowerCase() === 'skipped' ? '_' : word))

  return forbiddenAttribute.test(remainder)
}

const secretValue = /(?:bearer\s+\S+|(?:token|secret|password|api[_-]?key)\s*[=:]\s*\S+)/gi

function randomHex(bytes: number): string {
  return randomBytes(bytes).toString('hex')
}

const defaultIds: TelemetryIds = {
  traceId: () => randomHex(16),
  spanId: () => randomHex(8),
  requestId: () => randomUUID(),
}

function redact(value: string): string {
  return value.replaceAll(secretValue, '[REDACTED]').slice(0, 512)
}

function normalizeAttributes(attributes?: TelemetryAttributes): Readonly<Record<string, TelemetryScalar>> | undefined {
  if (!attributes || typeof attributes !== 'object') {
    return undefined
  }

  const output: Record<string, TelemetryScalar> = {}
  let inspected = 0

  for (const key in attributes) {
    if (!Object.hasOwn(attributes, key)) {
      continue
    }

    if (inspected++ >= 24) {
      break
    }

    if (isForbiddenAttribute(key)) {
      continue
    }

    let value: unknown

    try {
      value = attributes[key]
    } catch {
      continue
    }

    if (
      typeof value !== 'string' &&
      typeof value !== 'boolean' &&
      !(typeof value === 'number' && Number.isFinite(value))
    ) {
      continue
    }

    output[key.slice(0, 64)] = typeof value === 'string' ? redact(value) : value
  }

  return Object.keys(output).length > 0 ? output : undefined
}

const safeErrorNames = new Set([
  'Error',
  'TypeError',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'URIError',
  'EvalError',
  'AggregateError',
  'AbortError',
  'TimeoutError',
  'RateLimitError',
])

const safeErrorCode = /^[a-z0-9_.-]{1,64}$/i

type DiagnosticFields = { cause?: unknown; code?: unknown; status?: unknown; statusCode?: unknown }

function readProperty(value: DiagnosticFields, key: keyof DiagnosticFields): unknown {
  try {
    return value[key]
  } catch {
    return undefined
  }
}

// messages may embed upstream URLs carrying credentials, so only allow-listed fields leave the process
function errorDiagnostics(error: Error): { code?: string; status?: number } {
  let code: string | undefined
  let status: number | undefined
  let current: unknown = error

  for (let depth = 0; depth < 4 && current !== null && typeof current === 'object'; depth++) {
    if (code === undefined) {
      const candidate = readProperty(current, 'code')

      if (typeof candidate === 'string' && safeErrorCode.test(candidate)) {
        code = candidate
      }
    }

    if (status === undefined) {
      for (const key of ['status', 'statusCode'] as const) {
        const candidate = readProperty(current, key)

        if (typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= 100 && candidate <= 599) {
          status = candidate
          break
        }
      }
    }

    if (code !== undefined && status !== undefined) {
      break
    }

    current = readProperty(current, 'cause')
  }

  return { ...(code !== undefined ? { code } : {}), ...(status !== undefined ? { status } : {}) }
}

function normalizeError(error: unknown): TelemetryError {
  if (!(error instanceof Error)) {
    return { name: 'Error', message: 'Unknown failure' }
  }

  const name = safeErrorNames.has(error.name) ? error.name : 'Error'

  const message =
    name === 'TimeoutError'
      ? 'Operation timed out'
      : name === 'AbortError'
        ? 'Operation aborted'
        : name === 'RateLimitError'
          ? 'Operation rate limited'
          : 'Operation failed'

  return { name, message, ...errorDiagnostics(error) }
}

function labelsKey(labels: MetricLabels): string {
  return Object.entries(labels)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join(',')
}

// without an 'other' value the folded label is invalid, and the sample is dropped without a trace
function checkFoldedLabels(catalog: Readonly<Record<string, MetricDefinition>>): void {
  for (const [name, definition] of Object.entries(catalog)) {
    for (const key of definition.unknownAsOther ?? []) {
      if (!definition.labels[key]?.includes('other')) {
        throw new Error(`metric ${name}: label ${key} counts unknown values as 'other' but doesn't list it`)
      }
    }
  }
}

function foldUnknownLabels(definition: MetricDefinition, labels: MetricLabels): MetricLabels {
  if (!definition.unknownAsOther) {
    return labels
  }

  const folded = { ...labels }

  for (const key of definition.unknownAsOther) {
    const isUnknown = key in folded && !definition.labels[key].includes(folded[key])

    if (isUnknown) {
      folded[key] = 'other'
    }
  }

  return folded
}

function validLabels(definition: MetricDefinition, labels: MetricLabels): boolean {
  const expected = Object.keys(definition.labels).sort()
  const actual = Object.keys(labels).sort()

  if (expected.length !== actual.length || expected.some((key, index) => key !== actual[index])) {
    return false
  }

  return expected.every((key) => definition.labels[key].includes(labels[key]))
}

function escapePrometheus(value: string): string {
  return value.replaceAll('\\', String.raw`\\`).replaceAll('\n', String.raw`\n`).replaceAll('"', String.raw`\"`)
}

function renderLabels(labels: MetricLabels, extra?: ReadonlyArray<[string, string]>): string {
  const entries = [...Object.entries(labels), ...(extra ?? [])].sort(([a], [b]) => a.localeCompare(b))

  return entries.length === 0
    ? ''
    : `{${entries.map(([key, value]) => `${key}="${escapePrometheus(value)}"`).join(',')}}`
}

export function renderPrometheus(snapshot: MetricSnapshot): string {
  const lines: string[] = []

  for (const metric of snapshot) {
    lines.push(`# HELP ${metric.name} ${metric.definition.help}`, `# TYPE ${metric.name} ${metric.definition.kind}`)
    for (const series of metric.series) {
      if (metric.definition.kind === 'histogram') {
        let cumulative = 0

        for (let index = 0; index < (metric.definition.buckets?.length ?? 0); index++) {
          cumulative += series.buckets?.[index] ?? 0

          lines.push(
            `${metric.name}_bucket${renderLabels(series.labels, [['le', String(metric.definition.buckets?.[index])]])} ${cumulative}`,
          )
        }

        lines.push(
          `${metric.name}_bucket${renderLabels(series.labels, [['le', '+Inf']])} ${series.count ?? 0}`,
          `${metric.name}_sum${renderLabels(series.labels)} ${series.sum ?? 0}`,
          `${metric.name}_count${renderLabels(series.labels)} ${series.count ?? 0}`,
        )
      } else {
        lines.push(`${metric.name}${renderLabels(series.labels)} ${series.value}`)
      }
    }
  }

  return `${lines.join('\n')}\n`
}

export function createMemorySink(): TelemetrySink & { records: TelemetryRecord[] } {
  const records: TelemetryRecord[] = []

  return {
    records,
    export: async (batch) => {
      records.push(...batch)
    },
  }
}

type JsonConsoleSinkOptions = {
  write?: (line: string) => boolean | undefined
  waitForDrain?: (signal: AbortSignal) => Promise<void>
}

export function createJsonConsoleSink(options: JsonConsoleSinkOptions = {}): TelemetrySink {
  const write = options.write ?? ((line: string) => process.stdout.write(line))

  const waitForDrain =
    options.waitForDrain ??
    ((signal: AbortSignal) =>
      new Promise<void>((resolve, reject) => {
        const cleanup = () => {
          process.stdout.off('drain', onDrain)
          process.stdout.off('error', onError)
          signal.removeEventListener('abort', onAbort)
        }

        const onDrain = () => {
          cleanup()
          resolve()
        }

        const onError = (error: Error) => {
          cleanup()
          reject(error)
        }

        const onAbort = () => {
          cleanup()
          reject(new DOMException('Telemetry output aborted', 'AbortError'))
        }

        process.stdout.once('drain', onDrain)
        process.stdout.once('error', onError)
        signal.addEventListener('abort', onAbort, { once: true })
        if (signal.aborted) {
          onAbort()
        }
      }))

  return {
    export: async (records, signal) => {
      for (const record of records) {
        if (signal.aborted) {
          throw new DOMException('Telemetry output aborted', 'AbortError')
        }

        if (write(`${JSON.stringify(record)}\n`) === false) {
          await waitForDrain(signal)
        }
      }
    },
  }
}

function otlpId(hex: string | undefined): string | undefined {
  if (!hex || !/^[0-9a-f]+$/i.test(hex) || hex.length % 2 !== 0) {
    return undefined
  }

  return hex.toLowerCase()
}

export function createOtlpHttpSink(options: {
  endpoint: string
  fetch?: typeof fetch
  headers?: Readonly<Record<string, string>>
}): TelemetrySink {
  const url = otlpSignalUrl(options.endpoint, 'logs')
  const send = options.fetch ?? fetch

  return {
    export: async (records, signal) => {
      if (records.length === 0) {
        return
      }

      const byService = new Map<string, TelemetryRecord[]>()

      for (const record of records) {
        const serviceRecords = byService.get(record.service) ?? []

        serviceRecords.push(record)
        byService.set(record.service, serviceRecords)
      }

      const resourceLogs = Array.from(byService, ([service, serviceRecords]) => ({
        resource: {
          attributes: [{ key: 'service.name', value: { stringValue: service } }],
        },
        scopeLogs: [
          {
            scope: { name: '@brawltome/telemetry', version: '1' },
            logRecords: serviceRecords.map((record) => ({
              timeUnixNano: String(BigInt(Date.parse(record.timestamp)) * 1_000_000n),
              observedTimeUnixNano: String(BigInt(Date.now()) * 1_000_000n),
              severityNumber: { debug: 5, info: 9, warn: 13, error: 17 }[record.level],
              severityText: record.level.toUpperCase(),
              body: { stringValue: JSON.stringify(record) },
              ...(otlpId(record.traceId) ? { traceId: otlpId(record.traceId) } : {}),
              ...(otlpId(record.spanId) ? { spanId: otlpId(record.spanId) } : {}),
              attributes: [
                { key: 'brawltome.schema', value: { intValue: String(record.schema) } },
                { key: 'brawltome.event', value: { stringValue: record.event } },
              ],
            })),
          },
        ],
      }))

      const response = await send(url, {
        method: 'POST',
        headers: { ...options.headers, 'content-type': 'application/json' },
        body: JSON.stringify({ resourceLogs }),
        signal,
      })

      if (!response.ok) {
        throw new Error(`OTLP log export failed (${response.status})`)
      }
    },
  }
}

export function createFanoutSink(sinks: readonly TelemetrySink[]): TelemetrySink {
  if (sinks.length === 0) {
    throw new Error('At least one telemetry sink is required')
  }

  return {
    export: async (records, signal) => {
      const results = await Promise.allSettled(sinks.map((sink) => sink.export(records, signal)))

      if (results.some(({ status }) => status === 'rejected')) {
        throw new Error('One or more telemetry sinks failed')
      }
    },
  }
}

export type Telemetry = ReturnType<typeof createTelemetry>

export function createTelemetry(options: {
  service: string
  sink?: TelemetrySink
  capacity?: number
  maxSeriesPerMetric?: number
  operationKinds?: readonly string[]
  plannerNames?: readonly string[]
  drainIntervalMs?: number
  exportTimeoutMs?: number
  sampleRate?: number
  now?: () => number
  id?: () => string
  tracer?: Tracer
  openTelemetry?: {
    getTracer?: () => Tracer
    active?: () => Context
    setSpanContext?: (context: Context, spanContext: SpanContext) => Context
    setSpan?: (context: Context, span: Span) => Context
    with?: <T>(context: Context, work: () => T) => T
  }
}) {
  const capacity = Math.max(1, Math.min(options.capacity ?? 1000, 10_000))
  const metricsCatalog = buildMetricsCatalog(options.operationKinds ?? [], options.plannerNames ?? [])

  checkFoldedLabels(metricsCatalog)

  // operation_dead_letters keeps a series per kind in every work class, 130 with the api's 19 kinds and the cohorts
  const maxSeries = Math.max(1, Math.min(options.maxSeriesPerMetric ?? 256, 1024))
  const drainIntervalMs = Math.max(0, Math.min(options.drainIntervalMs ?? 1000, 60_000))
  const exportTimeoutMs = Math.max(1, Math.min(options.exportTimeoutMs ?? 250, 5_000))
  const sampleRate = Math.max(0, Math.min(options.sampleRate ?? 0.1, 1))
  const now = options.now ?? Date.now
  const generated = options.id

  const ids: TelemetryIds = generated
    ? {
        traceId: () => generated().replaceAll('-', '').padEnd(32, '0').slice(0, 32),
        spanId: () => generated().replaceAll('-', '').padEnd(16, '0').slice(0, 16),
        requestId: generated,
      }
    : defaultIds

  const storage = new AsyncLocalStorage<TelemetryContext>()
  const queue: TelemetryRecord[] = []
  const series = new Map<MetricName, Map<string, MetricSeries>>()
  let dropped = 0
  let exportFailures = 0
  let seriesDropped = 0
  let closed = false
  let activeExport: Promise<void> | undefined
  let activeExportTimedOut = false

  function enqueue(
    level: TelemetryRecord['level'],
    event: string,
    error?: unknown,
    attributes?: TelemetryAttributes,
  ): void {
    try {
      enqueueNormalized(level, event, error, normalizeAttributes(attributes))
    } catch {
      dropped++
    }
  }

  function enqueueNormalized(
    level: TelemetryRecord['level'],
    event: string,
    error: unknown,
    normalizedAttributes: Readonly<Record<string, TelemetryScalar>> | undefined,
  ): void {
    try {
      if (closed || queue.length >= capacity) {
        dropped++

        return
      }

      const context = storage.getStore()

      queue.push({
        schema: 1,
        timestamp: new Date(now()).toISOString(),
        service: options.service.slice(0, 80),
        level,
        event: event.slice(0, 120),
        ...(context ? { requestId: context.requestId, traceId: context.traceId, spanId: context.spanId } : {}),
        ...(normalizedAttributes ? { attributes: normalizedAttributes } : {}),
        ...(error !== undefined ? { error: normalizeError(error) } : {}),
      })
    } catch {
      dropped++
    }
  }

  function metric(name: MetricName, value: number, rawLabels: MetricLabels, mode: MetricKind): void {
    try {
      const definition = metricsCatalog[name]

      if (!definition || definition.kind !== mode || !Number.isFinite(value)) {
        seriesDropped++

        return
      }

      const labels = foldUnknownLabels(definition, rawLabels)

      if (!validLabels(definition, labels)) {
        seriesDropped++

        return
      }

      let byLabels = series.get(name)

      if (!byLabels) {
        byLabels = new Map()
        series.set(name, byLabels)
      }

      const key = labelsKey(labels)
      let current = byLabels.get(key)

      if (!current) {
        if (byLabels.size >= maxSeries) {
          seriesDropped++

          return
        }

        current = {
          labels: { ...labels },
          value: 0,
          ...(definition.kind === 'histogram' ? { count: 0, sum: 0, buckets: definition.buckets?.map(() => 0) } : {}),
        }

        byLabels.set(key, current)
      }

      if (mode === 'counter') {
        current.value += value
      } else if (mode === 'gauge') {
        current.value = value
      } else {
        current.count = (current.count ?? 0) + 1
        current.sum = (current.sum ?? 0) + value
        const bucket = definition.buckets?.findIndex((limit) => value <= limit) ?? -1

        if (bucket >= 0 && current.buckets) {
          current.buckets[bucket]++
        }
      }
    } catch {
      seriesDropped++
    }
  }

  async function drain(deadlineMs: number): Promise<void> {
    if (!options.sink) {
      return
    }

    if (!activeExport && queue.length > 0) {
      const batch = queue.splice(0, Math.min(queue.length, 100))
      const controller = new AbortController()

      activeExportTimedOut = false

      const exportPromise = Promise.resolve()
        .then(() => options.sink?.export(batch, controller.signal))
        .catch(() => {
          if (!activeExportTimedOut) {
            exportFailures++
          }
        })
        .finally(() => {
          if (activeExport === exportPromise) {
            activeExport = undefined
          }
        })

      activeExport = exportPromise
      const timeoutMs = Math.max(1, Math.min(deadlineMs, exportTimeoutMs))
      const timeout = setTimeout(() => controller.abort(), timeoutMs)

      void exportPromise.finally(() => clearTimeout(timeout))
    }

    if (!activeExport) {
      return
    }

    const observedExport = activeExport
    let timeout: ReturnType<typeof setTimeout> | undefined

    await Promise.race([
      observedExport,
      new Promise<void>((resolve) => {
        timeout = setTimeout(
          () => {
            if (activeExport === observedExport && !activeExportTimedOut) {
              activeExportTimedOut = true
              exportFailures++
            }

            resolve()
          },
          Math.max(1, Math.min(deadlineMs, exportTimeoutMs)),
        )
      }),
    ])

    if (timeout) {
      clearTimeout(timeout)
    }
  }

  const timer = drainIntervalMs > 0 ? setInterval(() => void drain(exportTimeoutMs), drainIntervalMs) : undefined

  timer?.unref?.()

  const metrics = {
    add: (name: MetricName, value: number, labels: MetricLabels) => metric(name, value, labels, 'counter'),
    set: (name: MetricName, value: number, labels: MetricLabels) => metric(name, value, labels, 'gauge'),
    observe: (name: MetricName, value: number, labels: MetricLabels) => metric(name, value, labels, 'histogram'),
    snapshot: (): MetricSnapshot =>
      Array.from(series, ([name, values]) => ({
        name,
        definition: metricsCatalog[name],
        series: Array.from(values.values(), (item) => ({
          ...item,
          labels: { ...item.labels },
          buckets: item.buckets ? [...item.buckets] : undefined,
        })),
      })),
  }

  function childContext(parent?: TelemetryContext): TelemetryContext {
    const traceId = parent?.traceId ?? ids.traceId()
    const sampled = parent?.sampled ?? Number.parseInt(traceId.slice(0, 8), 16) / 0xffffffff < sampleRate

    return {
      requestId: parent?.requestId ?? ids.requestId(),
      traceId,
      spanId: ids.spanId(),
      ...(parent ? { parentSpanId: parent.spanId } : {}),
      sampled,
    }
  }

  function contextFromHeaders(
    headers: Readonly<Record<string, string | null | undefined>>,
    contextOptions: { acceptIncoming?: boolean } = {},
  ): TelemetryContext {
    if (contextOptions.acceptIncoming) {
      return requestContextFromHeaders(headers, ids, contextOptions)
    }

    return childContext()
  }

  async function trace<T>(name: string, attributes: TelemetryAttributes, work: () => Promise<T>): Promise<T> {
    let productInvocation: Promise<T> | undefined

    const invokeProduct = (): Promise<T> => {
      productInvocation ??= Promise.resolve().then(work)

      return productInvocation
    }

    try {
      const parent = storage.getStore()
      let localContext = childContext(parent)
      const started = now()
      const callerAttributes = normalizeAttributes(attributes) ?? {}
      const normalized = normalizeAttributes({ 'brawltome.span': true, span: name, ...callerAttributes }) ?? {}
      let span: Span | undefined

      try {
        const tracer =
          options.tracer ??
          (options.openTelemetry?.getTracer ?? (() => otelTrace.getTracer(options.service.slice(0, 80))))()

        try {
          let parentContext = (options.openTelemetry?.active ?? (() => otelContext.active()))()

          if (parent) {
            parentContext = (
              options.openTelemetry?.setSpanContext ??
              ((context, spanContext) => otelTrace.setSpanContext(context, spanContext))
            )(parentContext, {
              traceId: parent.traceId,
              spanId: parent.spanId,
              traceFlags: parent.sampled ? 1 : 0,
              isRemote: true,
            })
          }

          span = tracer.startSpan(name.slice(0, 120), { attributes: normalized }, parentContext)
        } catch {
          span = undefined
        }
      } catch {
        span = undefined
      }

      if (span) {
        try {
          const spanContext = span.spanContext()

          if (isSpanContextValid(spanContext)) {
            localContext = {
              ...localContext,
              traceId: spanContext.traceId,
              spanId: spanContext.spanId,
              ...(parent ? { parentSpanId: parent.spanId } : {}),
              sampled: (spanContext.traceFlags & 1) === 1,
            }
          }
        } catch {
          // keep the local correlation ids when the provider has no valid span context
        }
      }

      const execute = async (): Promise<T> => {
        if (localContext.sampled) {
          enqueueNormalized('debug', 'trace.started', undefined, normalized)
        }

        try {
          const result = await invokeProduct()

          try {
            span?.setStatus({ code: SpanStatusCode.OK })
          } catch {
            // telemetry must never change the product result
          }

          if (localContext.sampled) {
            enqueueNormalized(
              'debug',
              'trace.completed',
              undefined,
              normalizeAttributes({ durationMs: now() - started, ...normalized }),
            )
          }

          return result
        } catch (error) {
          try {
            span?.recordException(error instanceof Error ? error : new Error('Unknown failure'))
          } catch {
            // error recording is independent of status recording and product errors
          }

          try {
            span?.setStatus({ code: SpanStatusCode.ERROR })
          } catch {
            // telemetry must keep the original product error
          }

          enqueueNormalized(
            'error',
            'trace.failed',
            error,
            normalizeAttributes({ durationMs: now() - started, ...normalized }),
          )

          throw error
        } finally {
          try {
            span?.end()
          } catch {
            // ending a provider span is fail-open
          }
        }
      }

      let invocation: Promise<T> | undefined

      const invoke = (): Promise<T> => {
        invocation ??= storage.run(localContext, execute)

        return invocation
      }

      if (!span) {
        return await invoke()
      }

      let activeContext: Context

      try {
        activeContext = (options.openTelemetry?.active ?? (() => otelContext.active()))()
      } catch {
        return await invoke()
      }

      try {
        activeContext = (
          options.openTelemetry?.setSpan ?? ((context, activeSpan) => otelTrace.setSpan(context, activeSpan))
        )(activeContext, span)
      } catch {
        return await invoke()
      }

      try {
        return await (options.openTelemetry?.with ?? ((context, activeWork) => otelContext.with(context, activeWork)))(
          activeContext,
          invoke,
        )
      } catch {
        return await (invocation ?? invoke())
      }
    } catch {
      return productInvocation ?? invokeProduct()
    }
  }

  async function flush(deadlineMs: number): Promise<void> {
    const deadline = now() + Math.max(0, deadlineMs)

    do {
      await drain(Math.max(1, deadline - now()))
    } while (queue.length > 0 && now() < deadline)

    if (queue.length > 0) {
      dropped += queue.length
      queue.length = 0
    }
  }

  async function shutdown(deadlineMs: number): Promise<void> {
    if (closed) {
      return
    }

    closed = true
    if (timer) {
      clearInterval(timer)
    }

    await flush(deadlineMs).catch(() => undefined)
  }

  return {
    ids,
    logger: {
      debug: (event: string, attributes?: TelemetryAttributes) => enqueue('debug', event, undefined, attributes),
      info: (event: string, attributes?: TelemetryAttributes) => enqueue('info', event, undefined, attributes),
      warn: (event: string, attributes?: TelemetryAttributes) => enqueue('warn', event, undefined, attributes),
      error: (event: string, error?: unknown, attributes?: TelemetryAttributes) =>
        enqueue('error', event, error, attributes),
    },
    metrics,
    current: () => storage.getStore(),
    run: <T>(context: TelemetryContext, work: () => T): T => storage.run(context, work),
    childContext,
    contextFromHeaders,
    trace,
    flush,
    shutdown,
    stats: () => ({ queued: queue.length, dropped, exportFailures, seriesDropped }),
  }
}

export function normalizeHttpRoute(pathname: string): (typeof route)[number] {
  if (pathname === '/health/live') {
    return 'health_live'
  }

  if (pathname === '/health/ready') {
    return 'health_ready'
  }

  if (pathname === '/health/serving' || pathname === '/api/health/serving') {
    return 'health_serving'
  }

  if (pathname === '/metrics' || pathname === '/internal/metrics' || pathname === '/api/metrics') {
    return 'metrics'
  }

  if (pathname.startsWith('/rpc') || pathname.startsWith('/v1/') || pathname === '/openapi.json') {
    return 'orpc'
  }

  if (pathname.startsWith('/auth')) {
    return 'auth'
  }

  if (pathname.startsWith('/internal/operations')) {
    return 'operations'
  }

  if (pathname.startsWith('/api/overlay')) {
    return 'overlay'
  }

  if (pathname.startsWith('/desktop/')) {
    return 'desktop'
  }

  if (pathname.startsWith('/events/')) {
    return 'events'
  }

  if (pathname.startsWith('/match-art/')) {
    return 'match_art'
  }

  return 'other'
}

export function statusClassOf(status: number): (typeof statusClass)[number] {
  const value = `${Math.max(1, Math.min(5, Math.floor(status / 100)))}xx`

  return statusClass.find((candidate) => candidate === value) ?? '5xx'
}

export function instrumentHttpHandler(
  telemetry: Telemetry,
  runtimeName: 'api' | 'operations-worker' | 'discord',
  handler: (request: Request) => Response | Promise<Response>,
  options: { acceptIncoming?: (request: Request) => boolean } = {},
): (request: Request) => Promise<Response> {
  return async (request) => {
    const context = telemetry.contextFromHeaders(
      {
        'x-request-id': request.headers.get('x-request-id'),
        traceparent: request.headers.get('traceparent'),
      },
      { acceptIncoming: options.acceptIncoming?.(request) === true },
    )

    const started = performance.now()
    let pathname: string

    try {
      pathname = new URL(request.url).pathname
    } catch {
      pathname = '/'
    }

    const routeName = normalizeHttpRoute(pathname)

    return telemetry.run(context, () =>
      telemetry.trace('http.server', { runtime: runtimeName, method: request.method, route: routeName }, async () => {
        let response: Response

        try {
          response = await handler(request)
        } catch (error) {
          const durationMs = performance.now() - started
          const labels = { runtime: runtimeName, method: request.method, route: routeName, status_class: '5xx' }

          telemetry.metrics.add('http_server_requests_total', 1, labels)
          telemetry.metrics.observe('http_server_duration_ms', durationMs, labels)

          telemetry.logger.error('http.request.failed', error, {
            method: request.method,
            route: routeName,
            status: 500,
            durationMs,
          })

          throw error
        }

        const durationMs = performance.now() - started

        const labels = {
          runtime: runtimeName,
          method: request.method,
          route: routeName,
          status_class: statusClassOf(response.status),
        }

        telemetry.metrics.add('http_server_requests_total', 1, labels)
        telemetry.metrics.observe('http_server_duration_ms', durationMs, labels)

        telemetry.logger.info('http.request.completed', {
          method: request.method,
          route: routeName,
          status: response.status,
          durationMs,
        })

        const headers = new Headers(response.headers)

        headers.set('x-request-id', context.requestId)

        return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
      }),
    )
  }
}

export type TelemetryFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

export async function telemetryFetch(
  telemetry: Telemetry,
  domain: 'api' | 'discord' | 'steam' | 'turnstile' | 'brawlhalla-v0' | 'brawlhalla-v1' | 'brawltools',
  fetcher: TelemetryFetch,
  input: RequestInfo | URL,
  init: RequestInit = {},
  options: { propagateContext?: boolean } = {},
): Promise<Response> {
  const context = telemetry.current()
  const headers = new Headers(init.headers)

  if (context && options.propagateContext) {
    headers.set('x-request-id', context.requestId)
    headers.set('traceparent', formatTraceparent(context))
  }

  const started = performance.now()

  try {
    const response = await fetcher(input, { ...init, headers })
    const outcome = response.ok ? 'succeeded' : response.status === 404 ? 'not_found' : 'failed'

    telemetry.metrics.add('source_calls_total', 1, { domain, outcome })
    telemetry.metrics.observe('source_duration_ms', performance.now() - started, { domain, outcome })

    return response
  } catch (error) {
    telemetry.metrics.add('source_calls_total', 1, { domain, outcome: 'failed' })
    telemetry.metrics.observe('source_duration_ms', performance.now() - started, { domain, outcome: 'failed' })
    telemetry.logger.error('source.call.failed', error, { domain })
    throw error
  }
}

export async function observeSourceCall<T>(
  telemetry: Telemetry,
  domain: 'api' | 'discord' | 'steam' | 'turnstile' | 'brawlhalla-v0' | 'brawlhalla-v1' | 'brawltools',
  work: () => Promise<T>,
): Promise<T> {
  const started = performance.now()

  try {
    const result = await telemetry.trace('source.call', { domain }, work)

    telemetry.metrics.add('source_calls_total', 1, { domain, outcome: 'succeeded' })
    telemetry.metrics.observe('source_duration_ms', performance.now() - started, { domain, outcome: 'succeeded' })

    return result
  } catch (error) {
    telemetry.metrics.add('source_calls_total', 1, { domain, outcome: 'failed' })
    telemetry.metrics.observe('source_duration_ms', performance.now() - started, { domain, outcome: 'failed' })
    telemetry.logger.error('source.call.failed', error, { domain })
    throw error
  }
}

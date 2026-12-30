import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import type { Context } from '@opentelemetry/api'
import { createContextKey, context as otelContext, trace as otelTrace, ROOT_CONTEXT } from '@opentelemetry/api'
import type { Telemetry } from '../src/index'
import {
  createJsonConsoleSink,
  createMemorySink,
  createTelemetry,
  parseTraceparent,
  renderPrometheus,
  requestContextFromHeaders,
} from '../src/index'

function recordEveryOperationMetric(telemetry: Telemetry, kind: string): void {
  telemetry.metrics.add('operation_attempts_total', 1, {
    kind,
    work_class: 'interactive',
    outcome: 'succeeded',
    cohort: 'none',
  })

  telemetry.metrics.observe('operation_duration_ms', 10, { kind, work_class: 'interactive', outcome: 'succeeded' })

  telemetry.metrics.set('operation_dead_letters', 0, {
    kind,
    work_class: 'interactive',
    reason: 'execution',
    cohort: 'none',
  })

  telemetry.metrics.add('operations_pruned_total', 1, { kind })
  telemetry.metrics.set('schedule_lateness_ms', 0, { kind })
  telemetry.metrics.add('schedule_missed_windows_total', 1, { kind })
  telemetry.metrics.add('refresh_failures_total', 1, { kind, failure_category: 'execution' })
}

describe('telemetry foundation', () => {
  afterEach(() => {
    mock.restore()
  })

  test('propagates deterministic request and trace context across asynchronous work', async () => {
    const sink = createMemorySink()

    const telemetry = createTelemetry({
      service: 'test',
      sink,
      now: () => 1_700_000_000_000,
      id: (() => {
        const ids = ['1'.repeat(32), '2'.repeat(16), '3'.repeat(32), '4'.repeat(16)]

        return () => ids.shift() ?? '5'.repeat(32)
      })(),
    })

    const context = requestContextFromHeaders(
      { 'x-request-id': 'request-123', traceparent: `00-${'a'.repeat(32)}-${'b'.repeat(16)}-01` },
      telemetry.ids,
      { acceptIncoming: true },
    )

    await telemetry.run(context, async () => {
      await Promise.resolve()
      expect(telemetry.current()).toEqual(context)
      telemetry.logger.info('request.completed', { route: 'orpc' })
    })

    await telemetry.flush(50)

    expect(sink.records[0]).toMatchObject({
      timestamp: '2023-11-14T22:13:20.000Z',
      service: 'test',
      event: 'request.completed',
      requestId: 'request-123',
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
    })
  })

  test('replaces malformed context and rejects all-zero W3C identifiers', () => {
    const ids = { traceId: () => '1'.repeat(32), spanId: () => '2'.repeat(16), requestId: () => 'request-new' }

    expect(parseTraceparent(`00-${'0'.repeat(32)}-${'1'.repeat(16)}-01`)).toBeNull()

    expect(
      requestContextFromHeaders({ 'x-request-id': 'contains spaces', traceparent: 'bad' }, ids, {
        acceptIncoming: true,
      }),
    ).toEqual({
      requestId: 'request-new',
      traceId: '1'.repeat(32),
      spanId: '2'.repeat(16),
      sampled: true,
    })
  })

  test('redacts forbidden attributes and never recursively serializes arbitrary errors', async () => {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'test', sink, drainIntervalMs: 0 })

    const error = Object.assign(new Error('failed token=secret-value'), {
      authorization: 'Bearer secret',
      response: { body: 'private payload' },
    })

    telemetry.logger.error('source.failed', error, {
      api_key: 'secret',
      cookie: 'session=secret',
      operationId: 'safe-correlation-id',
      payload: 'private',
    })

    await telemetry.flush(50)

    expect(JSON.stringify(sink.records)).not.toContain('secret-value')
    expect(JSON.stringify(sink.records)).not.toContain('private payload')

    expect(sink.records[0]).toMatchObject({
      error: { name: 'Error', message: 'Operation failed' },
      attributes: { operationId: 'safe-correlation-id' },
    })
  })

  async function isLogged(name: string): Promise<boolean> {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'test', sink, drainIntervalMs: 0 })

    telemetry.logger.info('attribute', { [name]: 1 })
    await telemetry.flush(50)

    return sink.records[0]?.attributes?.[name] === 1
  }

  test.each([
    'skippedGuilds',
    'pagesSkipped',
    'skipped',
    'pages_skipped',
    'storedGuilds',
    'pagesRead',
    'remainingCalls',
    'durationMs',
    'operationId',
    'timelineKey',
    'viewport',
  ])('logs the harmless attribute %s', async (name) => {
    expect(await isLogged(name)).toBe(true)
  })

  test.each([
    'ip',
    'IP',
    'ips',
    'ipv4',
    'ipAddress',
    'iPAddress',
    'IPAddress',
    'clientIp',
    'clientIP',
    'clientIPs',
    'clientip',
    'clientipaddress',
    'client_ip',
    'client-ip',
    'client.ip',
    'remote_ip',
    'remoteIp',
    'taskIp',
    'taskip',
    'hashIp',
    'x-real-ip',
    'cf-connecting-ip',
    'CF_CONNECTING_IP',
    'skippedIp',
    'skipped_ip',
    'skippedip',
    'ipSkipped',
    'ipskipped',
    'participantsIp',
    'participantsip',
    'token',
    'tokens',
    'accessToken',
    'accesstoken',
    'access_token',
    'refreshTokens',
    'ACCESS_TOKEN',
    'skippedToken',
    'url',
    'URL',
    'urls',
    'callbackUrl',
    'callbackURL',
    'callbackurl',
    'callback_url',
    'hourlyUrl',
    'hourlyurl',
    'body',
    'requestBody',
    'request_body',
    'responsebody',
    'payload',
    'header',
    'requestHeaders',
    'authorization',
    'proxyAuthorization',
    'cookie',
    'setCookie',
    'set-cookie',
    'sessionCookies',
    'secret',
    'clientSecret',
    'internal_secret',
    'password',
    'userPassword',
    'apiKey',
    'APIKey',
    'apikey',
    'api_key',
    'api-key',
    'x-api-key',
    'userAgent',
    'useragent',
    'user_agent',
  ])('never logs the private attribute %s', async (name) => {
    expect(await isLogged(name)).toBe(false)
  })

  test('keeps redacted messages but exposes allow-listed error codes and HTTP statuses', async () => {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'test', sink, drainIntervalMs: 0 })

    class LeaderboardSourceError extends Error {
      readonly code = 'source_transport_failed'
    }

    const postgresError = Object.assign(new Error('duplicate key value violates unique constraint'), {
      name: 'PostgresError',
      code: '23505',
      detail: 'Key (id)=(secret-row) already exists.',
    })

    const httpError = Object.assign(new Error('Brawlhalla API error: 503 for /player/1?api_key=leaked-key'), {
      status: 503,
    })

    const wrapped = new Error('Brawlhalla API timeout', {
      cause: Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }),
    })

    telemetry.logger.error('leaderboard', new LeaderboardSourceError('upstream https://x/?api_key=leaked-key'))
    telemetry.logger.error('postgres', postgresError)
    telemetry.logger.error('http', httpError)
    telemetry.logger.error('wrapped', wrapped)
    telemetry.logger.error('unsafe-code', Object.assign(new Error('x'), { code: 'api_key=leaked-key value' }))
    telemetry.logger.error('long-code', Object.assign(new Error('x'), { code: 'a'.repeat(65) }))
    telemetry.logger.error('numeric-code', Object.assign(new Error('x'), { code: 42, status: 99, statusCode: 'x' }))
    telemetry.logger.error('status-code', Object.assign(new Error('x'), { statusCode: 429 }))
    await telemetry.flush(50)

    expect(JSON.stringify(sink.records)).not.toContain('leaked-key')
    expect(JSON.stringify(sink.records)).not.toContain('secret-row')

    expect(sink.records.map((record) => record.error)).toEqual([
      { name: 'Error', message: 'Operation failed', code: 'source_transport_failed' },
      { name: 'Error', message: 'Operation failed', code: '23505' },
      { name: 'Error', message: 'Operation failed', status: 503 },
      { name: 'Error', message: 'Operation failed', code: 'ETIMEDOUT' },
      { name: 'Error', message: 'Operation failed' },
      { name: 'Error', message: 'Operation failed' },
      { name: 'Error', message: 'Operation failed' },
      { name: 'Error', message: 'Operation failed', status: 429 },
    ])
  })

  test('rejects nested, cyclic, non-finite, huge, and malicious runtime values deterministically', async () => {
    const sink = createMemorySink()
    const telemetry = createTelemetry({ service: 'test', sink, drainIntervalMs: 0 })
    const cyclic: Record<string, unknown> = {}

    cyclic.self = cyclic

    const attributes: Record<string, unknown> = {
      safe: 'yes',
      nested: { private: true },
      cyclic,
      nan: Number.NaN,
      infinity: Number.POSITIVE_INFINITY,
      bool: true,
    }

    for (let index = 0; index < 10_000; index++) {
      attributes[`extra${index}`] = `value${index}`
    }

    const error = new Error('private')

    error.name = 'Bearer malicious-secret'

    telemetry.logger.error('adversarial', error, attributes)
    await telemetry.flush(50)

    expect(sink.records[0]?.attributes).toMatchObject({ safe: 'yes', bool: true })
    expect(Object.keys(sink.records[0]?.attributes ?? {})).toHaveLength(20)
    expect(sink.records[0]?.attributes).not.toHaveProperty('nested')
    expect(sink.records[0]?.attributes).not.toHaveProperty('cyclic')
    expect(sink.records[0]?.attributes).not.toHaveProperty('nan')
    expect(sink.records[0]?.attributes).not.toHaveProperty('infinity')
    expect(sink.records[0]?.error).toEqual({ name: 'Error', message: 'Operation failed' })
    expect(JSON.stringify(sink.records)).not.toContain('malicious-secret')
  })

  test('does not overlap exports when a sink ignores abort after timeout', async () => {
    let active = 0
    let maximumActive = 0
    let release: (() => void) | undefined

    const blocked = new Promise<void>((resolve) => {
      release = resolve
    })

    const telemetry = createTelemetry({
      service: 'test',
      drainIntervalMs: 0,
      exportTimeoutMs: 5,
      sink: {
        export: async () => {
          active++
          maximumActive = Math.max(maximumActive, active)
          await blocked
          active--
        },
      },
    })

    telemetry.logger.info('one')
    await telemetry.flush(10)
    telemetry.logger.info('two')
    await telemetry.flush(10)
    expect(maximumActive).toBe(1)
    expect(telemetry.stats().exportFailures).toBe(1)
    release?.()
    await Bun.sleep(0)
    await telemetry.flush(20)
    expect(maximumActive).toBe(1)
  })

  test('JSON output honors backpressure and aborts a blocked drain', async () => {
    let signalObserved = false

    const sink = createJsonConsoleSink({
      write: () => false,
      waitForDrain: async (signal) => {
        await new Promise<void>((_resolve, reject) => {
          signal.addEventListener(
            'abort',
            () => {
              signalObserved = true
              reject(new DOMException('aborted', 'AbortError'))
            },
            { once: true },
          )
        })
      },
    })

    const telemetry = createTelemetry({ service: 'test', sink, drainIntervalMs: 0, exportTimeoutMs: 5 })

    telemetry.logger.info('blocked')

    await telemetry.flush(20)

    expect(signalObserved).toBe(true)
    expect(telemetry.stats().exportFailures).toBe(1)
  })

  test('bounds queued records and isolates throwing sinks', async () => {
    const telemetry = createTelemetry({
      service: 'test',
      capacity: 2,
      drainIntervalMs: 0,
      sink: {
        export: async () => {
          throw new Error('offline')
        },
      },
    })

    expect(() => {
      telemetry.logger.info('one')
      telemetry.logger.info('two')
      telemetry.logger.info('three')
    }).not.toThrow()

    expect(telemetry.stats()).toEqual({ queued: 2, dropped: 1, exportFailures: 0, seriesDropped: 0 })
    await expect(telemetry.shutdown(10)).resolves.toBeUndefined()
    expect(telemetry.stats().exportFailures).toBe(1)
  })

  test('bridges local traces through the standard OpenTelemetry tracer interface', async () => {
    const observed: { name?: string; attributes?: unknown; ended?: boolean; status?: number } = {}

    const tracer = {
      startSpan(name: string, options: { attributes?: unknown }) {
        observed.name = name
        observed.attributes = options.attributes

        return {
          setStatus(status: { code: number }) {
            observed.status = status.code

            return this
          },
          recordException() {},
          end() {
            observed.ended = true
          },
        }
      },
    }

    const telemetry = createTelemetry({ service: 'test', drainIntervalMs: 0, tracer: tracer as never })

    await telemetry.trace('standard.span', { safe: true, nested: { rejected: true } }, async () => 'done')

    expect(observed).toMatchObject({
      name: 'standard.span',
      attributes: { safe: true },
      ended: true,
      status: 1,
    })
  })

  test('keeps product work fail-open when each OpenTelemetry boundary throws', async () => {
    const productError = new Error('product failure')

    function throwingSpan(method?: 'spanContext' | 'setStatus' | 'recordException' | 'end') {
      return {
        spanContext() {
          if (method === 'spanContext') {
            throw new Error('span context failed')
          }

          return { traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), traceFlags: 1 }
        },
        setStatus() {
          if (method === 'setStatus') {
            throw new Error('status failed')
          }

          return this
        },
        recordException() {
          if (method === 'recordException') {
            throw new Error('exception recording failed')
          }
        },
        end() {
          if (method === 'end') {
            throw new Error('end failed')
          }
        },
      }
    }

    const successCases: Array<{ name: string; options?: object; breakOpenTelemetry?: () => void }> = [
      {
        name: 'context setup',
        options: {
          now: () => {
            throw new Error('clock failed')
          },
        },
      },
      {
        name: 'tracer acquisition',
        breakOpenTelemetry: () => {
          spyOn(otelTrace, 'getTracer').mockImplementation(() => {
            throw new Error('acquisition failed')
          })
        },
      },
      {
        name: 'startSpan',
        options: {
          tracer: {
            startSpan: () => {
              throw new Error('start failed')
            },
          },
        },
      },
      { name: 'spanContext', options: { tracer: { startSpan: () => throwingSpan('spanContext') } } },
      { name: 'setStatus', options: { tracer: { startSpan: () => throwingSpan('setStatus') } } },
      { name: 'end', options: { tracer: { startSpan: () => throwingSpan('end') } } },
      {
        name: 'active context',
        options: { tracer: { startSpan: () => throwingSpan() } },
        breakOpenTelemetry: () => {
          spyOn(otelContext, 'active').mockImplementation(() => {
            throw new Error('active failed')
          })
        },
      },
      {
        name: 'setSpan',
        options: { tracer: { startSpan: () => throwingSpan() } },
        breakOpenTelemetry: () => {
          spyOn(otelTrace, 'setSpan').mockImplementation(() => {
            throw new Error('set span failed')
          })
        },
      },
      {
        name: 'context.with before callback',
        options: { tracer: { startSpan: () => throwingSpan() } },
        breakOpenTelemetry: () => {
          spyOn(otelContext, 'with').mockImplementation(() => {
            throw new Error('context failed')
          })
        },
      },
      {
        name: 'context.with after callback',
        options: { tracer: { startSpan: () => throwingSpan() } },
        breakOpenTelemetry: () => {
          spyOn(otelContext, 'with').mockImplementation((_context, activeWork, _receiver, ...args) => {
            void activeWork(...args)
            throw new Error('context failed after callback')
          })
        },
      },
    ]

    for (const testCase of successCases) {
      testCase.breakOpenTelemetry?.()

      let calls = 0
      const telemetry = createTelemetry({ service: 'test', drainIntervalMs: 0, ...testCase.options })

      await expect(
        telemetry.trace(testCase.name, {}, async () => {
          calls++

          return 'product result'
        }),
      ).resolves.toBe('product result')

      expect(calls).toBe(1)
      mock.restore()
    }

    for (const method of ['recordException', 'setStatus', 'end'] as const) {
      let calls = 0

      const telemetry = createTelemetry({
        service: 'test',
        drainIntervalMs: 0,
        tracer: { startSpan: () => throwingSpan(method) } as never,
      })

      await expect(
        telemetry.trace(method, {}, async () => {
          calls++
          throw productError
        }),
      ).rejects.toBe(productError)

      expect(calls).toBe(1)
    }
  })

  test('passes incoming correlation context to the provider as the exported parent', async () => {
    const incoming = {
      requestId: 'req-parent',
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      sampled: true,
    }

    const activeKey = createContextKey('active')

    spyOn(otelContext, 'active').mockReturnValue(ROOT_CONTEXT.setValue(activeKey, true))

    let parentContext = ROOT_CONTEXT

    const telemetry = createTelemetry({
      service: 'test',
      drainIntervalMs: 0,
      tracer: {
        startSpan: (_name: string, _options: unknown, context: Context) => {
          parentContext = context

          return {
            spanContext: () => ({ traceId: incoming.traceId, spanId: 'c'.repeat(16), traceFlags: 1 }),
            setStatus() {
              return this
            },
            recordException() {},
            end() {},
          }
        },
      } as never,
    })

    await telemetry.run(incoming, () => telemetry.trace('child', {}, async () => undefined))

    expect(parentContext.getValue(activeKey)).toBe(true)

    expect(otelTrace.getSpanContext(parentContext)).toEqual({
      traceId: incoming.traceId,
      spanId: incoming.spanId,
      traceFlags: 1,
      isRemote: true,
    })
  })

  test('uses valid provider span identifiers as canonical correlation identifiers', async () => {
    const telemetry = createTelemetry({
      service: 'test',
      drainIntervalMs: 0,
      sampleRate: 0,
      id: () => 'c'.repeat(32),
      tracer: {
        startSpan: () => ({
          spanContext: () => ({ traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), traceFlags: 1 }),
          setStatus() {
            return this
          },
          recordException() {},
          end() {},
        }),
      } as never,
    })

    const observed = await telemetry.trace('canonical', {}, async () => telemetry.current())

    expect(observed).toMatchObject({ traceId: 'a'.repeat(32), spanId: 'b'.repeat(16), sampled: true })
  })

  test('uses a fixed metric catalog and bounded series', () => {
    const telemetry = createTelemetry({ service: 'test', maxSeriesPerMetric: 2, drainIntervalMs: 0 })

    telemetry.metrics.add('http_server_requests_total', 1, {
      runtime: 'api',
      method: 'GET',
      route: 'orpc',
      status_class: '2xx',
    })

    telemetry.metrics.add('http_server_requests_total', 1, {
      runtime: 'api',
      method: 'GET',
      route: 'unknown-id-123',
      status_class: '2xx',
    })

    telemetry.metrics.add('unknown_metric' as never, 1, {})

    telemetry.metrics.observe('http_server_duration_ms', 125, {
      runtime: 'api',
      method: 'GET',
      route: 'orpc',
      status_class: '2xx',
    })

    const operationKinds = [
      'interactive-player-refresh',
      'player-discovery-projection',
      'clan-discovery-projection',
      'discovery-reconciliation',
      'statistics-ranked-collection',
      'statistics-lifetime-collection',
      'statistics-publication',
    ]

    const operationTelemetry = createTelemetry({ service: 'test', operationKinds, drainIntervalMs: 0 })

    for (const kind of operationKinds) {
      operationTelemetry.metrics.add('operation_attempts_total', 1, {
        kind,
        work_class:
          kind === 'interactive-player-refresh'
            ? 'primary-monitoring'
            : kind.startsWith('statistics-')
              ? 'global-statistics'
              : 'projection',
        outcome: 'succeeded',
        cohort: 'none',
      })
    }

    operationTelemetry.metrics.add('operation_attempts_total', 1, {
      kind: 'statistics-player-42',
      work_class: 'global-statistics',
      outcome: 'succeeded',
      cohort: 'none',
    })

    const output = renderPrometheus([...telemetry.metrics.snapshot(), ...operationTelemetry.metrics.snapshot()])

    expect(output).toContain('http_server_requests_total{method="GET",route="orpc",runtime="api",status_class="2xx"} 1')
    expect(output).toContain('http_server_duration_ms_bucket')
    expect(output).not.toContain('unknown-id-123')
    expect(output).toContain('kind="interactive-player-refresh"')
    expect(output).toContain('kind="clan-discovery-projection"')
    expect(output).toContain('kind="discovery-reconciliation"')
    expect(output).toContain('kind="statistics-publication"')
    expect(output).not.toContain('statistics-player-42')
    expect(telemetry.stats().seriesDropped).toBe(2)
    expect(operationTelemetry.stats().seriesDropped).toBe(1)
  })

  test('keeps operation metrics only for the kinds it is given', () => {
    const telemetry = createTelemetry({ service: 'test', operationKinds: ['clan-refresh'], drainIntervalMs: 0 })
    const withoutKinds = createTelemetry({ service: 'test', drainIntervalMs: 0 })

    for (const kind of ['clan-refresh', 'statistics-player-42']) {
      recordEveryOperationMetric(telemetry, kind)
      recordEveryOperationMetric(withoutKinds, kind)
    }

    const keptKinds = telemetry.metrics.snapshot().flatMap(({ series }) => series.map(({ labels }) => labels.kind))

    expect(keptKinds).toEqual(new Array(7).fill('clan-refresh'))
    expect(telemetry.stats().seriesDropped).toBe(7)
    expect(withoutKinds.metrics.snapshot()).toEqual([])
    expect(withoutKinds.stats().seriesDropped).toBe(14)
  })

  test('keeps every dead letter series the queue reports, one per kind, work class and cohort', () => {
    const kinds = [
      'primary-player-verification',
      'interactive-player-refresh',
      'clan-refresh',
      'clan-weekly-snapshot',
      'clan-leaderboard',
      'clan-leaderboard-refresh',
      'player-name-verification',
      'ranking-retention',
      'leaderboard-deep-crawl',
      'player-discovery-projection',
      'clan-discovery-projection',
      'discovery-reconciliation',
      'leaderboard-1v1',
      'leaderboard-2v2',
      'leaderboard-solo-2v2',
      'leaderboard-3v3',
      'season-picks',
      'esports-refresh',
      'esports-sets-backfill',
    ]

    const telemetry = createTelemetry({ service: 'operations-worker', operationKinds: kinds, drainIntervalMs: 0 })

    const workClasses = [
      'interactive',
      'primary-monitoring',
      'leaderboard',
      'global-statistics',
      'projection',
      'maintenance',
    ]

    // the interactive refresh kinds also keep an admission series in every work class
    const admissionKinds = ['interactive-player-refresh', 'clan-refresh']

    for (const workClass of workClasses) {
      for (const kind of kinds) {
        telemetry.metrics.set('operation_dead_letters', 0, {
          kind,
          work_class: workClass,
          reason: 'execution',
          cohort: 'none',
        })
      }

      for (const kind of admissionKinds) {
        telemetry.metrics.set('operation_dead_letters', 0, {
          kind,
          work_class: workClass,
          reason: 'admission_rejected',
          cohort: 'none',
        })
      }
    }

    // player refreshes keep a series per cohort in the two classes a cohort runs in
    for (const workClass of ['interactive', 'primary-monitoring']) {
      for (const cohort of ['recently-viewed', 'ranked-coverage']) {
        telemetry.metrics.set('operation_dead_letters', 0, {
          kind: 'interactive-player-refresh',
          work_class: workClass,
          reason: 'execution',
          cohort,
        })
      }
    }

    const deadLetters = telemetry.metrics.snapshot().find(({ name }) => name === 'operation_dead_letters')

    expect(telemetry.stats().seriesDropped).toBe(0)
    expect(deadLetters?.series.filter(({ labels }) => labels.kind === 'clan-weekly-snapshot')).toHaveLength(6)
  })

  test('counts deep crawl metrics with an unknown mode or region as other', () => {
    const telemetry = createTelemetry({ service: 'operations-worker', sink: createMemorySink(), capacity: 10 })

    telemetry.metrics.add('leaderboard_deep_crawl_pages_total', 1, { mode: '1v1', region: 'EU', outcome: 'read' })
    telemetry.metrics.add('leaderboard_deep_crawl_pages_total', 1, { mode: '3v3', region: 'MARS', outcome: 'read' })
    telemetry.metrics.add('leaderboard_deep_crawl_changed_total', 2, { mode: '2v2', region: 'MARS', change: 'team' })
    telemetry.metrics.add('leaderboard_deep_crawl_pages_total', 1, { mode: '1v1', region: 'EU', outcome: 'lost' })

    const snapshot = telemetry.metrics.snapshot()
    const pages = snapshot.find((metric) => metric.name === 'leaderboard_deep_crawl_pages_total')
    const changed = snapshot.find((metric) => metric.name === 'leaderboard_deep_crawl_changed_total')

    expect(pages?.series.map(({ labels, value }) => ({ labels, value }))).toEqual([
      { labels: { mode: '1v1', region: 'EU', outcome: 'read' }, value: 1 },
      { labels: { mode: 'other', region: 'other', outcome: 'read' }, value: 1 },
    ])

    expect(changed?.series.map(({ labels, value }) => ({ labels, value }))).toEqual([
      { labels: { mode: '2v2', region: 'other', change: 'team' }, value: 2 },
    ])

    // only mode and region fold into other, an unknown outcome still drops the series
    expect(telemetry.stats().seriesDropped).toBe(1)
  })

  test('counts planner failures under the names it is given and the rest as other', () => {
    const telemetry = createTelemetry({ service: 'operations-worker', plannerNames: ['freshness'], drainIntervalMs: 0 })

    telemetry.metrics.add('worker_planner_failures_total', 1, { planner: 'freshness' })
    telemetry.metrics.add('worker_planner_failures_total', 2, { planner: 'unlisted' })

    const failures = telemetry.metrics.snapshot().find(({ name }) => name === 'worker_planner_failures_total')

    expect(failures?.series.map(({ labels, value }) => ({ labels, value }))).toEqual([
      { labels: { planner: 'freshness' }, value: 1 },
      { labels: { planner: 'other' }, value: 2 },
    ])

    expect(telemetry.stats().seriesDropped).toBe(0)
  })

  test('counts desktop requests, lobby cards and refreshes, and drops labels it does not know', () => {
    const telemetry = createTelemetry({ service: 'api', sink: createMemorySink(), capacity: 10 })

    telemetry.metrics.add('desktop_requests_total', 1, { endpoint: 'lobby', outcome: 'ok' })
    telemetry.metrics.observe('desktop_request_duration_ms', 12, { endpoint: 'lobby' })
    telemetry.metrics.add('desktop_lobby_cards_total', 1, { match_type: '1v1', source: 'none' })
    telemetry.metrics.add('refresh_requests_total', 1, { kind: 'player', outcome: 'accepted', source: 'desktop-api' })

    const snapshot = telemetry.metrics.snapshot()
    const seriesOf = (name: string) => snapshot.find((metric) => metric.name === name)?.series[0]

    expect(seriesOf('desktop_requests_total')?.value).toBe(1)
    expect(seriesOf('desktop_request_duration_ms')?.count).toBe(1)
    expect(seriesOf('desktop_lobby_cards_total')?.value).toBe(1)
    expect(seriesOf('refresh_requests_total')?.value).toBe(1)
    expect(telemetry.stats().seriesDropped).toBe(0)

    telemetry.metrics.add('desktop_lobby_cards_total', 1, { match_type: '3v3', source: 'none' })

    const afterUnknown = telemetry.metrics.snapshot()

    expect(afterUnknown.find((metric) => metric.name === 'desktop_lobby_cards_total')?.series).toHaveLength(1)
    expect(telemetry.stats().seriesDropped).toBe(1)
  })

  test('counts every desktop sign-in endpoint, and the requests that were signed out', () => {
    const telemetry = createTelemetry({ service: 'api', sink: createMemorySink(), capacity: 10 })

    for (const endpoint of ['link', 'link_token', 'session', 'sign_out']) {
      telemetry.metrics.add('desktop_requests_total', 1, { endpoint, outcome: 'signed_out' })
      telemetry.metrics.observe('desktop_request_duration_ms', 12, { endpoint })
    }

    expect(telemetry.stats().seriesDropped).toBe(0)
  })

  test('accepts analytics metrics with allow-listed labels and drops unknown values', () => {
    const telemetry = createTelemetry({ service: 'api', sink: createMemorySink(), capacity: 10 })

    telemetry.metrics.add('analytics_pageviews_total', 1, { route: '/player/[id]', device: 'mobile' })
    telemetry.metrics.add('analytics_pageviews_total', 1, { route: '/player/123', device: 'mobile' })
    telemetry.metrics.observe('analytics_web_vitals', 0.08, { name: 'CLS', route: '/', device: 'desktop' })
    telemetry.metrics.add('analytics_events_dropped_total', 3, { reason: 'invalid' })
    const snapshot = telemetry.metrics.snapshot()
    const pageviews = snapshot.find((metric) => metric.name === 'analytics_pageviews_total')

    expect(pageviews?.series).toHaveLength(1)
    expect(snapshot.some((metric) => metric.name === 'analytics_web_vitals')).toBe(true)
    expect(telemetry.stats().seriesDropped).toBe(1)
  })

  test('web vitals buckets resolve CLS above 0.25 and keep millisecond buckets', () => {
    const telemetry = createTelemetry({ service: 'api', sink: createMemorySink(), capacity: 10 })

    telemetry.metrics.observe('analytics_web_vitals', 0.8, { name: 'CLS', route: '/', device: 'desktop' })
    const output = renderPrometheus(telemetry.metrics.snapshot())

    for (const le of ['0.5', '1', '2.5', '0.25', '100', '8000']) {
      expect(output).toContain(`le="${le}"`)
    }
  })
})

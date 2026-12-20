import { createPostgresAccounts } from '@brawltome/accounts'
import { createPostgresDailySalts } from '@brawltome/analytics'
import { brawlhallaV0RequestLimit } from '@brawltome/bhapi'
import { createClanRefreshReservations, createPostgresClans } from '@brawltome/clan'
import { createPostgresDiscovery } from '@brawltome/discovery'
import type { Migration, ModuleRuntime } from '@brawltome/foundation'
import { checkModuleList, createS3ObjectStore, listPublicApiSections } from '@brawltome/foundation'
import {
  createPlayerRefreshReservations,
  createPostgresCareerPlayers,
  createPostgresLeaderboardRanked,
  createPostgresPlayerReferences,
  createPostgresProfileViews,
  createPostgresRankedPlayers,
} from '@brawltome/player'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { createPostgresRanking, readPlayerBoardRanks } from '@brawltome/ranking'
import { createReplayJobs, inspectReplayQueue } from '@brawltome/replays'
import { createPostgresRequestAdmission } from '@brawltome/request-admission'
import { createPostgresStatistics } from '@brawltome/statistics'
import { instrumentHttpHandler, observeSourceCall, renderPrometheus } from '@brawltome/telemetry'
import { trpcServer } from '@hono/trpc-server'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { buildSessionCookie, parseCookies, SESSION_COOKIE, SESSION_COOKIE_TTL_SEC } from './auth/cookies'
import { internalSecretValid } from './auth/internal-secret'
import {
  buildRefreshTrustCookie,
  issueRefreshTrust,
  REFRESH_TRUST_COOKIE,
  verifyRefreshTrust,
} from './auth/refresh-trust-cookie'
import { createAuthRoutes } from './auth/routes'
import { verifyTurnstileResult } from './auth/turnstile'
import { isBotUserAgent } from './bot-user-agent'
import { readClientIp, requestWithVerifiedClientIp } from './client-ip'
import { createApiDatabase } from './database-pools'
import { readMinimumDesktopVersion } from './desktop/desktop-version'
import { createDesktopRefresher } from './desktop/request-refresh'
import { createHealthRoutes } from './health-routes'
import { createModuleLogger } from './module-logger'
import { apiModules } from './modules'
import { createDiscordBotProcedures } from './orpc/discord-bot'
import { createOrpcRoutes } from './orpc/mount'
import { createOrpcRouter } from './orpc/router'
import { createSiteVisitProcedures } from './orpc/site-visits'
import { createVisitorRefreshProcedures } from './orpc/visitor-refresh'
import { createVisitorViewProcedures } from './orpc/visitor-views'
import { createPostgresReadiness } from './postgres-readiness'
import { createRefreshEventStreams } from './refresh-event-streams'
import { readReplayConfig } from './replay-config'
import { appRouter } from './router'
import { createDesktopRankedRoutes } from './routes/desktop-ranked.routes'
import { createDesktopV1Routes, lobbiesPerMinute } from './routes/desktop-v1.routes'
import { createRefreshEventRoutes } from './routes/refresh-events.routes'
import { createReplayWorkerRoutes } from './routes/replay-worker.routes'
import { readAuthenticatedRefreshIpLimit, readPort, readRuntimeConfig, readShutdownAnnounceMs } from './runtime-config'
import { createRuntimeLifecycle } from './runtime-lifecycle'
import { createRuntimeTelemetry } from './telemetry'
import { createDailyVisitorKeys, createServerBoundSalts, createVisitLimiter } from './visits'

if (!process.env.INTERNAL_API_SECRET || process.env.INTERNAL_API_SECRET.length < 32) {
  throw new Error('INTERNAL_API_SECRET must be set and at least 32 characters')
}

const databaseUrl = process.env.DATABASE_URL

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required')
}

const refreshTrustSecret = process.env.REFRESH_TRUST_COOKIE_SECRET

if (!refreshTrustSecret || Buffer.byteLength(refreshTrustSecret) < 32) {
  throw new Error('REFRESH_TRUST_COOKIE_SECRET must be set and at least 32 bytes')
}

const authenticatedRefreshIpLimit = readAuthenticatedRefreshIpLimit(process.env.AUTHENTICATED_REFRESH_IP_LIMIT)
const desktopMinimumVersion = readMinimumDesktopVersion(process.env.DESKTOP_MINIMUM_VERSION)

checkModuleList(apiModules)

const telemetry = createRuntimeTelemetry('api')
const runtimeConfig = readRuntimeConfig(process.env)
const shutdownAnnounceMs = readShutdownAnnounceMs(process.env.RUNTIME_SHUTDOWN_ANNOUNCE_MS)
// one client for every module: see database-pools.ts for how its size fits the Postgres connection budget
const database = createApiDatabase(databaseUrl)
const accountsRuntime = createPostgresAccounts(database)
const { accounts } = accountsRuntime
const careerPlayerQueries = createPostgresCareerPlayers(database)

const rankedPlayerQueries = createPostgresRankedPlayers(database, {
  resolveCareerMainLegend: (brawlhallaId) => careerPlayerQueries.mainLegendById(brawlhallaId),
})

const profileViews = createPostgresProfileViews(database)
const leaderboardStandings = createPostgresLeaderboardRanked(database)
const discovery = createPostgresDiscovery(database)

const playerReferenceQueries = createPostgresPlayerReferences(database)

const refreshOperations = createPostgresRefreshOperations({ database })
const refreshEvents = createRefreshEventStreams({ source: refreshOperations, telemetry })

const requestAdmission = createPostgresRequestAdmission(database, {
  authenticatedIpLimit: authenticatedRefreshIpLimit,
  sourceLimits: { 'brawlhalla-v0': brawlhallaV0RequestLimit },
})

const ranking = createPostgresRanking(database)
const statistics = createPostgresStatistics(database)
const clanRepo = createPostgresClans(database)
const clanRefreshReservations = createClanRefreshReservations(database)
const playerRefreshReservations = createPlayerRefreshReservations(database)
const dailySalts = createPostgresDailySalts(database)
const replayConfig = readReplayConfig(process.env)
const replayFiles = replayConfig.storage ? createS3ObjectStore(replayConfig.storage) : undefined

const replayArt = replayConfig.art
  ? { store: createS3ObjectStore(replayConfig.art.storage), baseUrl: replayConfig.art.baseUrl }
  : undefined

const moduleLogger = createModuleLogger(telemetry.logger)

const moduleRuntime: ModuleRuntime = {
  database,
  logger: moduleLogger,
  metrics: telemetry.metrics,
  objectStore: replayFiles,
  replayOperatorAccountIds: replayConfig.operatorAccountIds,
  replaysOpen: replayConfig.isOpen,
  replayArt,
  admitApiClient: ({ clientId, requestLimitPerWindow }) =>
    requestAdmission.admitActorOnce({ kind: 'api-client', clientId, requestLimitPerWindow }),
}

const postgresReadiness = createPostgresReadiness(
  database.sql,
  apiModules.flatMap((module): readonly Migration[] => module.migrations),
)

const server = { current: undefined as ReturnType<typeof Bun.serve> | undefined }

const lifecycle = createRuntimeLifecycle({
  ...runtimeConfig,
  readinessProbes: [{ name: 'postgres-schema', check: postgresReadiness.check }],
  stopAdmission: () => {
    void server.current?.stop(false)
  },
  closers: [
    {
      name: 'api-server',
      close: async () => {
        await server.current?.stop(true)
      },
    },
    { name: 'refresh-events', close: refreshEvents.close },
    // after the server and the event streams: nothing uses the database once they have stopped
    { name: 'database', close: () => database.close() },
    { name: 'telemetry', close: () => telemetry.shutdown(runtimeConfig.cleanupReserveMs) },
  ],
})

const sharedCtx = {
  telemetry,
  database,
  playerReferenceQueries,
  discoveryQueries: discovery,
  rankedPlayerQueries,
  careerPlayerQueries,
  playerRefreshReservations,
  requestAdmission,
  verifyRefreshChallenge: (token: string, remoteIp: string) =>
    observeSourceCall(telemetry, 'turnstile', () => verifyTurnstileResult(token, remoteIp, telemetry.logger)),
  rankingQueries: ranking.queries,
  statisticsQueries: statistics,
  clanRepo,
  clanRefreshReservations,
  accounts,
  profileViews,
  leaderboardStandings,
}

const discordBot = createDiscordBotProcedures(sharedCtx)
const visitorRefresh = createVisitorRefreshProcedures({ ...sharedCtx, refreshTrustSecret })
const visitorViews = createVisitorViewProcedures({ requestAdmission, profileViews })

// the salt has no secret of its own: any value that stays the same across restarts and lives only in the
// environment will do
const visitorSalts = createServerBoundSalts({ serverSecret: refreshTrustSecret, storedSaltFor: dailySalts.saltFor })

const siteVisits = createSiteVisitProcedures({
  // the site waits 3 s for a page view to be counted, so a slower read is a view nobody is waiting for
  visitorKeys: createDailyVisitorKeys({ now: Date.now, loadSalt: visitorSalts, readTimeoutMs: 2_000 }),
  // far more pages a minute than a person opens, so only scripts hit it
  limiter: createVisitLimiter(120, Date.now),
  // two searches a second for a whole minute, which typing doesn't reach
  eventLimiter: createVisitLimiter(120, Date.now),
})

const orpcRouter = createOrpcRouter(apiModules, moduleRuntime, {
  discord: discordBot,
  refresh: visitorRefresh,
  views: visitorViews,
  visits: siteVisits,
})

const app = new Hono()

const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3001')
  .split(',')
  .map((origin) => origin.trim())
  .filter((origin) => origin.length > 0)

const authConfig = {
  discordClientId: process.env.DISCORD_CLIENT_ID ?? '',
  discordClientSecret: process.env.DISCORD_CLIENT_SECRET ?? '',
  discordRedirectUri: process.env.DISCORD_REDIRECT_URI ?? 'http://localhost:3000/auth/discord/callback',
  webOrigin: process.env.WEB_ORIGIN ?? corsOrigins[0] ?? 'http://localhost:3001',
  steamReturnUrl: process.env.STEAM_RETURN_URL ?? 'http://localhost:3000/auth/steam/callback',
  steamRealm: process.env.STEAM_REALM ?? 'http://localhost:3000',
}

app.use(
  '/*',
  cors({
    origin: (origin) => (corsOrigins.includes(origin) ? origin : null),
    credentials: true,
    allowHeaders: ['Content-Type', 'Traceparent', 'X-Request-Id'],
  }),
)

app.route(
  '/auth',
  createAuthRoutes({
    accounts,
    requestAdmission,
    verificationOperations: refreshOperations,
    config: authConfig,
    observeSourceCall: (domain, work) => observeSourceCall(telemetry, domain, work),
    logger: telemetry.logger,
  }),
)

app.route(
  '/api/overlay',
  createDesktopRankedRoutes({
    playerReferences: playerReferenceQueries,
    rankedPlayers: rankedPlayerQueries,
    playerRefreshReservations,
    requestAdmission,
  }),
)

app.route(
  '/desktop/v1',
  createDesktopV1Routes({
    minimumVersion: desktopMinimumVersion,
    lobbyReads: {
      rankedPlayers: rankedPlayerQueries,
      playerReferences: playerReferenceQueries,
      leaderboardStandings,
      readBoardRanks: (input) => readPlayerBoardRanks(database.sql, input),
    },
    refresher: createDesktopRefresher({ playerRefreshReservations, requestAdmission, telemetry }),
    lobbyLimiter: createVisitLimiter(lobbiesPerMinute, Date.now),
    telemetry,
  }),
)

app.route('/events', createRefreshEventRoutes(refreshEvents))

// the replay worker on VM 106 claims parse jobs here; without a bucket (local development) there is nothing to serve
if (replayFiles) {
  const replayJobs = createReplayJobs({
    database,
    objectStore: replayFiles,
    artStore: replayArt?.store ?? null,
    accounts,
    logger: moduleLogger,
  })

  app.route('/internal/replays', createReplayWorkerRoutes({ jobs: replayJobs, token: replayConfig.workerToken }))
}

app.use(
  '/trpc/*',
  trpcServer({
    router: appRouter,
    createContext: async (_opts, c) => {
      const clientIp = readClientIp(c.req.raw.headers)
      const ua = c.req.header('x-original-ua') ?? c.req.header('user-agent') ?? ''
      const isBot = isBotUserAgent(ua)

      const internalSecret = c.req.header('x-internal-secret') ?? undefined
      const discordInternalSecret = c.req.header('x-discord-internal-secret') ?? undefined

      const cookies = parseCookies(c.req.header('cookie'))
      const rawToken = cookies[SESSION_COOKIE] ?? null
      const authentication = await accounts.authenticate(rawToken)
      const refreshTrustToken = cookies[REFRESH_TRUST_COOKIE]
      const refreshTrusted = verifyRefreshTrust(refreshTrustToken, refreshTrustSecret)

      if (authentication.status === 'signedIn' && authentication.extended && rawToken) {
        c.header('Set-Cookie', buildSessionCookie(rawToken, SESSION_COOKIE_TTL_SEC), { append: true })
      }

      return {
        ...sharedCtx,
        clientIp,
        isBot,
        internalSecret,
        discordInternalSecret,
        account: authentication.status === 'signedIn' ? authentication.account : null,
        refreshTrust: {
          trusted: refreshTrusted,
          grant: () => {
            if (!refreshTrusted && authentication.status !== 'signedIn') {
              c.header('Set-Cookie', buildRefreshTrustCookie(issueRefreshTrust(refreshTrustSecret)), { append: true })
            }
          },
        },
      }
    },
  }),
)

// oRPC is served next to tRPC while the modules move over one by one: /rpc/*, /v1/*, /openapi.json and /docs
app.route(
  '/',
  createOrpcRoutes({
    telemetry,
    internalSecret: process.env.INTERNAL_API_SECRET,
    discordInternalSecret: process.env.DISCORD_INTERNAL_API_SECRET,
    router: orpcRouter,
    publicSections: listPublicApiSections(apiModules),
  }),
)

app.route('/health', createHealthRoutes(lifecycle))

app.get('/metrics', async (c) => {
  if (!internalSecretValid(c.req.header('x-metrics-secret'), process.env.METRICS_SCRAPE_SECRET)) {
    return c.json({ error: 'unauthorized' }, 401)
  }

  try {
    const [operations, quota, replays] = await Promise.all([
      refreshOperations.inspectTelemetry(),
      requestAdmission.inspectCurrentUsage(),
      inspectReplayQueue(database.sql),
    ])

    for (const [status, count] of Object.entries(replays.jobsByStatus)) {
      telemetry.metrics.set('replay_jobs', count, { status })
    }

    telemetry.metrics.set('replay_oldest_pending_age_ms', replays.oldestPendingAgeMs, {})

    for (const item of operations.oldestPending) {
      telemetry.metrics.set('operation_oldest_pending_age_ms', item.ageMs, { work_class: item.workClass })
    }

    for (const item of operations.deadLetters) {
      telemetry.metrics.set('operation_dead_letters', item.count, {
        work_class: item.workClass,
        kind: item.kind,
        reason: item.reason,
        cohort: item.cohort,
      })
    }

    for (const item of operations.scheduleLateness) {
      telemetry.metrics.set('schedule_lateness_ms', item.latenessMs, { kind: item.kind })
    }

    for (const item of quota.domains) {
      telemetry.metrics.set('source_quota_used', item.used, { domain: item.domain })
      telemetry.metrics.set('source_quota_limit', item.limit, { domain: item.domain })
    }
  } catch (error) {
    telemetry.logger.error('metrics.measurement.failed', error)
  }

  return c.body(renderPrometheus(telemetry.metrics.snapshot()), 200, {
    'content-type': 'text/plain; version=0.0.4; charset=utf-8',
    'cache-control': 'no-store',
  })
})

const port = readPort('PORT', process.env.PORT, 3000)

const instrumentedFetch = instrumentHttpHandler(
  telemetry,
  'api',
  async (request) => {
    const verifiedRequest = requestWithVerifiedClientIp(
      request,
      server.current?.requestIP(request)?.address ?? '0.0.0.0',
      process.env.INTERNAL_API_SECRET,
    )

    let pathname: string

    try {
      pathname = new URL(verifiedRequest.url).pathname
    } catch {
      return Response.json({ error: 'invalid_request_url' }, { status: 400 })
    }

    if (pathname.startsWith('/health/')) {
      return app.fetch(verifiedRequest)
    }

    // event streams outlive Bun's 10 s idle timeout between keep-alives; each stream bounds its own lifetime
    if (pathname.startsWith('/events/')) {
      server.current?.timeout(request, 0)
    }

    const finishWork = lifecycle.startWork()

    if (!finishWork) {
      return Response.json({ error: 'service_unavailable' }, { status: 503, headers: { 'retry-after': '1' } })
    }

    try {
      return await app.fetch(verifiedRequest)
    } finally {
      finishWork()
    }
  },
  {
    acceptIncoming: (request) =>
      internalSecretValid(request.headers.get('x-internal-secret') ?? undefined, process.env.INTERNAL_API_SECRET),
  },
)

server.current = Bun.serve({ port, fetch: instrumentedFetch })
lifecycle.markReady()

let shutdownRequested = false

function requestShutdown(): void {
  if (shutdownRequested) {
    return
  }

  shutdownRequested = true
  // keep serving while /health/serving reports draining, so Traefik stops routing here before admission stops
  lifecycle.announceShutdown()
  // open event streams end now: browsers reconnect after the stream's retry delay and land on the replacement once
  // Traefik's serving check drops this container; until then this process answers them with another retry hint
  refreshEvents.drain()

  setTimeout(() => {
    lifecycle.beginShutdown()

    void lifecycle.shutdown().then(({ drained, cleanupCompleted, errors }) => {
      if (!drained || !cleanupCompleted) {
        process.exit(1)
      }

      if (errors.length > 0) {
        process.exitCode = 1
      }
    })
  }, shutdownAnnounceMs)
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, requestShutdown)
}

telemetry.logger.info('api.started', { port })

import { createPostgresAccounts } from '@brawltome/accounts'
import {
  createDailyVisitorKeys,
  createPostgresDailySalts,
  createServerBoundSalts,
  createVisitLimiter,
} from '@brawltome/analytics'
import { brawlhallaV0RequestLimit } from '@brawltome/bhapi'
import { createClanRefreshReservations, createPostgresClans } from '@brawltome/clan'
import { createPostgresDesktopSignIn } from '@brawltome/desktop-sign-in'
import { createPostgresDiscovery } from '@brawltome/discovery'
import type { Migration } from '@brawltome/foundation'
import { checkModuleList, listPublicApiSections } from '@brawltome/foundation'
import {
  createPlayerRefreshReservations,
  createPlayerRefreshSettledListener,
  createPostgresCareerPlayers,
  createPostgresLeaderboardRanked,
  createPostgresPlayerReferences,
  createPostgresProfileViews,
  createPostgresRankedPlayers,
} from '@brawltome/player'
import { createPostgresRefreshOperations } from '@brawltome/queue'
import { readBoardPlaces, readPlayerBoardRanks, readValhallanEvidence, readValhallanList } from '@brawltome/ranking'
import type { ReplaysDeps } from '@brawltome/replays'
import {
  canUseReplays,
  createMatchArt,
  createReplayJobs,
  inspectReplayQueue,
  keepMatch,
  readParseArt,
  readPatchNotes,
  readReplaysConfig,
  readReplayUsage,
} from '@brawltome/replays'
import { createPostgresRequestAdmission } from '@brawltome/request-admission'
import { createS3ObjectStore } from '@brawltome/s3'
import { instrumentHttpHandler, observeSourceCall, renderPrometheus } from '@brawltome/telemetry'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { readAuthConfig } from './auth/auth-config'
import { createAuthRoutes } from './auth/routes'
import { secretsMatch } from './auth/secrets-match'
import { verifyTurnstileResult } from './auth/turnstile'
import { requestWithVerifiedClientIp } from './client-ip'
import { createApiDatabase } from './database-pools'
import { createDesktopReplays } from './desktop/desktop-replays'
import { readMinimumDesktopVersion } from './desktop/desktop-version'
import { createDesktopRefresher } from './desktop/request-refresh'
import { linkRequestsPerMinute, tokenRequestsPerAddress, tokenRequestsPerMinute } from './desktop/sign-in-routes'
import { createHealthRoutes } from './health-routes'
import { jobContracts } from './job-contracts'
import { createModuleLogger } from './module-logger'
import type { ApiRuntime } from './modules'
import { apiModules } from './modules'
import { createDiscordBotProcedures } from './orpc/discord-bot'
import { createOrpcRoutes } from './orpc/mount'
import { createOrpcRouter } from './orpc/router'
import { createSiteVisitProcedures } from './orpc/site-visits'
import { createVisitorRefreshProcedures } from './orpc/visitor-refresh'
import { createVisitorViewProcedures } from './orpc/visitor-views'
import { createPostgresReadiness } from './postgres-readiness'
import { createRefreshEventStreams } from './refresh-event-streams'
import { MATCH_ART_PATH, readReplayStorageConfig } from './replay-storage-config'
import { createDesktopRankedRoutes } from './routes/desktop-ranked.routes'
import { createDesktopV1Routes, requestsPerMinute } from './routes/desktop-v1.routes'
import { createMatchArtRoutes } from './routes/match-art.routes'
import { createRefreshEventRoutes } from './routes/refresh-events.routes'
import { createReplayWorkerRoutes } from './routes/replay-worker.routes'
import { readAuthenticatedRefreshIpLimit, readPort, readRuntimeConfig, readShutdownAnnounceMs } from './runtime-config'
import { createRuntimeLifecycle } from './runtime-lifecycle'
import { createRuntimeTelemetry } from './telemetry'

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

const authConfig = readAuthConfig(process.env)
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

const playerReferenceQueries = createPostgresPlayerReferences(database)
const discovery = createPostgresDiscovery(database)

const refreshOperations = createPostgresRefreshOperations({ database }, { contracts: jobContracts })
const refreshEvents = createRefreshEventStreams({ source: createPlayerRefreshSettledListener(database), telemetry })

const requestAdmission = createPostgresRequestAdmission(database, {
  authenticatedIpLimit: authenticatedRefreshIpLimit,
  sourceLimits: { 'brawlhalla-v0': brawlhallaV0RequestLimit },
})

const clanRepo = createPostgresClans(database)
const clanRefreshReservations = createClanRefreshReservations(database)
const playerRefreshReservations = createPlayerRefreshReservations(database)
const dailySalts = createPostgresDailySalts(database)
const replayConfig = readReplayStorageConfig(process.env)
const replaysConfig = readReplaysConfig(process.env)
const replayFiles = replayConfig.storage ? createS3ObjectStore(replayConfig.storage) : null

const replayArt = replayConfig.art
  ? { store: createS3ObjectStore(replayConfig.art.storage), hosts: replayConfig.art.hosts }
  : null

const moduleLogger = createModuleLogger(telemetry.logger)

// null without a bucket (local development), where there is nowhere to keep a replay
const replaysDeps: ReplaysDeps | null = replayFiles && {
  database,
  objectStore: replayFiles,
  artStore: replayArt?.store ?? null,
  accounts,
  logger: moduleLogger,
}

// about sixty matches' art packs
const matchArtCacheBytes = 32 * 1024 * 1024

const moduleRuntime: ApiRuntime = {
  database,
  logger: moduleLogger,
  discovery: { metrics: telemetry.metrics },
  player: {
    readBoardPlaces: (players) => readBoardPlaces(database.sql, players),
    searchPlayers: async (query) => (await discovery.search(query)).players,
  },
  replays: {
    files: replayFiles,
    art: replayArt,
    operatorAccountIds: replaysConfig.operatorAccountIds,
    isOpen: replaysConfig.isOpen,
  },
  apiKeys: {
    admitClient: ({ clientId, requestLimitPerWindow }) =>
      requestAdmission.admitActorOnce({ kind: 'api-client', clientId, requestLimitPerWindow }),
    usageReaders: [(clientId) => readReplayUsage(database.sql, clientId)],
  },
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

const refreshDependencies = {
  playerReferenceQueries,
  rankedPlayerQueries,
  careerPlayerQueries,
  playerRefreshReservations,
  requestAdmission,
  verifyRefreshChallenge: (token: string, remoteIp: string) =>
    observeSourceCall(telemetry, 'turnstile', () =>
      verifyTurnstileResult(token, remoteIp, { secret: authConfig.turnstileSecretKey, logger: telemetry.logger }),
    ),
  clanRepo,
  clanRefreshReservations,
}

const discordBot = createDiscordBotProcedures(refreshDependencies)
const visitorRefresh = createVisitorRefreshProcedures({ ...refreshDependencies, refreshTrustSecret })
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

// ahead of the cors rules below: any site that plays a match loads its art
if (replayArt) {
  const matchArt = createMatchArt({ artStore: replayArt.store, cacheBytes: matchArtCacheBytes })

  app.route(MATCH_ART_PATH, createMatchArtRoutes({ matchArt, artBaseUrl: replayArt.hosts.files }))
}

app.use(
  '/*',
  cors({
    origin: (origin) => (authConfig.corsOrigins.includes(origin) ? origin : null),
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
      readValhallans: (brawlhallaIds) => readValhallanEvidence(database.sql, brawlhallaIds),
    },
    readValhallanList: () => readValhallanList(database.sql),
    refresher: createDesktopRefresher({ playerRefreshReservations, requestAdmission, telemetry }),
    limiter: createVisitLimiter(requestsPerMinute, Date.now),
    desktopSignIn: createPostgresDesktopSignIn(database),
    siteOrigin: authConfig.webOrigin,
    canUpload: (accountId) => replaysDeps !== null && canUseReplays(replaysConfig, accountId),
    replays: replaysDeps && createDesktopReplays(replaysDeps, replaysConfig.operatorAccountIds),
    linkLimiter: createVisitLimiter(linkRequestsPerMinute, Date.now),
    tokenLimiter: createVisitLimiter(tokenRequestsPerMinute, Date.now),
    tokenAddressLimiter: createVisitLimiter(tokenRequestsPerAddress, Date.now),
    telemetry,
  }),
)

app.route('/events', createRefreshEventRoutes(refreshEvents))

// the replay worker on VM 106 claims parse jobs here
if (replaysDeps) {
  const replayJobs = createReplayJobs({ ...replaysDeps, readPatchNotes })

  app.route('/internal/replays', createReplayWorkerRoutes({ jobs: replayJobs, token: replayConfig.workerToken }))
}

// serves /rpc/*, /v1/*, /openapi.json and /docs
app.route(
  '/',
  createOrpcRoutes({
    telemetry,
    internalSecret: process.env.INTERNAL_API_SECRET,
    discordInternalSecret: process.env.DISCORD_INTERNAL_API_SECRET,
    router: orpcRouter,
    publicSections: listPublicApiSections(apiModules),
    readArt: async (digest) => {
      // the docs always show this one, also when nobody played it for months
      await keepMatch(database, digest)

      return readParseArt({ database, artStore: replayArt?.store ?? null, artHosts: replayArt?.hosts ?? null }, digest)
    },
  }),
)

app.route('/health', createHealthRoutes(lifecycle))

app.get('/metrics', async (c) => {
  if (!secretsMatch(c.req.header('x-metrics-secret'), process.env.METRICS_SCRAPE_SECRET)) {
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
    telemetry.metrics.set('replay_art_oldest_pending_age_ms', replays.oldestArtPendingAgeMs, {})

    for (const [kind, count] of Object.entries(replays.failedArtJobs)) {
      telemetry.metrics.set('replay_art_failed_jobs', count, { kind })
    }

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

    // event streams outlive the server's idle timeout between keep-alives; each stream bounds its own lifetime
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
      secretsMatch(request.headers.get('x-internal-secret') ?? undefined, process.env.INTERNAL_API_SECRET),
  },
)

// longer than the 90 s traefik keeps a connection it doesn't use, so it never sends a request into one closed here.
// bun's default of 10 s also drops a GET that is still being answered
server.current = Bun.serve({ port, fetch: instrumentedFetch, idleTimeout: 120 })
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

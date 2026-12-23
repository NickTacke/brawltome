// the TanStack Start build only exports a fetch handler, so something has to listen on the port and answer for the
// files in dist/client
//
// on SIGTERM it drains for zero-downtime deploys (see infra/app/deploy.sh): /health/serving reports draining while
// pages are still answered, so a load balancer that checks it moves traffic to the replacement before the port closes
import { join, resolve } from 'node:path'

type SiteFetch = (request: Request) => Response | Promise<Response>
type StartServer = { fetch: SiteFetch }
type IsDraining = () => boolean
type FlushableTelemetry = { shutdown(deadlineMs: number): Promise<void> }

const siteRoot = resolve(import.meta.dir, '../../apps/site/dist')
const clientRoot = join(siteRoot, 'client')
const immutableCacheControl = 'public, max-age=31536000, immutable'
// above the 10 second api timeout, or bun's default of 10 drops the connection before the error page is sent
const idleTimeoutSeconds = 30
const livenessPath = '/health/live'
const servingPath = '/health/serving'
// long enough for a load balancer that checks /health/serving every 2 seconds to drop this container first
const shutdownAnnounceMs = 5_000
// the announce, the drain and the flush together must stay under the 20 second stop_grace_period in compose.yml
const shutdownDrainMs = 5_000
const telemetryFlushMs = 2_000

function readPort(): number {
  const port = Number(process.env.PORT)

  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('start site server: PORT is not a valid port')
  }

  return port
}

// a fixed list of paths means a request can never reach a file outside dist/client
function listStaticFiles(): Map<string, string> {
  const files = new Map<string, string>()

  for (const file of new Bun.Glob('**/*').scanSync({ cwd: clientRoot })) {
    files.set(`/${file}`, join(clientRoot, file))
  }

  return files
}

// the url keeps a space in a file name as %20, the list holds the name as it is on disk
function decodePath(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname)
  } catch {
    return undefined
  }
}

// vite hashes everything under /assets, the rest of public/ keeps its name between releases
function isHashedAsset(pathname: string): boolean {
  return pathname.startsWith('/assets/')
}

// during a deploy the old release is asked for files of the new one. a kept answer would hide them from everyone for
// minutes, and from that browser for hours
function answerMissingAsset(): Response {
  return new Response('not found', { status: 404, headers: { 'cache-control': 'no-store' } })
}

function serveStaticFile(staticFiles: Map<string, string>, request: Request): Response | undefined {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return undefined
  }

  const pathname = decodePath(new URL(request.url).pathname)

  if (pathname === undefined) {
    return undefined
  }

  const filePath = staticFiles.get(pathname)

  if (!filePath) {
    return isHashedAsset(pathname) ? answerMissingAsset() : undefined
  }

  const headers = isHashedAsset(pathname) ? { 'cache-control': immutableCacheControl } : undefined

  return new Response(Bun.file(filePath), { headers })
}

// liveness only, so an api outage shows the error page instead of the container dropping out of routing
function answerLiveness(request: Request): Response | undefined {
  if (new URL(request.url).pathname !== livenessPath) {
    return undefined
  }

  return new Response('ok', { headers: { 'cache-control': 'no-store' } })
}

// load balancer membership: routing here should stop once this reports draining
function answerServing(request: Request, isDraining: IsDraining): Response | undefined {
  if (new URL(request.url).pathname !== servingPath) {
    return undefined
  }

  const headers = { 'cache-control': 'no-store' }

  if (isDraining()) {
    return Response.json({ status: 'draining' }, { status: 503, headers })
  }

  return Response.json({ status: 'serving' }, { headers })
}

export function createSiteFetch(
  staticFiles: Map<string, string>,
  startServer: StartServer,
  isDraining: IsDraining,
): SiteFetch {
  return (request) =>
    answerLiveness(request) ??
    answerServing(request, isDraining) ??
    serveStaticFile(staticFiles, request) ??
    startServer.fetch(request)
}

// the site build's server module; its fetch is trusted to be the site's own handler
function readStartServer(serverModule: unknown): StartServer {
  if (typeof serverModule !== 'object' || serverModule === null || !('default' in serverModule)) {
    throw new Error(`load the site server from ${siteRoot}: the module has no default export`)
  }

  const startServer = serverModule.default

  if (!isStartServer(startServer)) {
    throw new Error(`load the site server from ${siteRoot}: the default export has no fetch handler`)
  }

  return startServer
}

function isStartServer(value: unknown): value is StartServer {
  return typeof value === 'object' && value !== null && 'fetch' in value && typeof value.fetch === 'function'
}

// apps/site/src/server/telemetry.ts keeps the site's telemetry here; absent until the site has loaded it
function readSiteTelemetry(): FlushableTelemetry | undefined {
  const siteGlobal: typeof globalThis & { __brawltomeSiteTelemetry?: unknown } = globalThis
  const telemetry = siteGlobal.__brawltomeSiteTelemetry

  return isFlushableTelemetry(telemetry) ? telemetry : undefined
}

function isFlushableTelemetry(value: unknown): value is FlushableTelemetry {
  return typeof value === 'object' && value !== null && 'shutdown' in value && typeof value.shutdown === 'function'
}

// sends the last logs; bounded, so an export that hangs can't hold the exit past the grace period
export async function flushTelemetry(telemetry: FlushableTelemetry | undefined, timeoutMs: number): Promise<void> {
  if (!telemetry) {
    return
  }

  const flushed = telemetry.shutdown(timeoutMs).catch(() => undefined)

  await Promise.race([flushed, Bun.sleep(timeoutMs)])
}

async function start(): Promise<void> {
  const port = readPort()
  const staticFiles = listStaticFiles()
  const startServer = readStartServer(await import(join(siteRoot, 'server/server.js')))

  let isDraining = false

  const server = Bun.serve({
    hostname: '0.0.0.0',
    port,
    idleTimeout: idleTimeoutSeconds,
    fetch: createSiteFetch(staticFiles, startServer, () => isDraining),
  })

  console.log(`site listening on port ${server.port}`)

  let isExiting = false

  const exit = async () => {
    if (isExiting) {
      return
    }

    isExiting = true
    await flushTelemetry(readSiteTelemetry(), telemetryFlushMs)
    process.exit(0)
  }

  const closeAfterAnnounce = () => {
    // a request that outlives the drain is cut off, so the container never waits for docker's kill
    setTimeout(() => void exit(), shutdownDrainMs)

    void server.stop().then(exit)
  }

  const stop = () => {
    if (isDraining) {
      return
    }

    isDraining = true
    setTimeout(closeAfterAnnounce, shutdownAnnounceMs)
  }

  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
}

if (import.meta.main) {
  await start()
}

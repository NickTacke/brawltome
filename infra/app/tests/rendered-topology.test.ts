import { beforeAll, describe, expect, test } from 'bun:test'
import { resolve } from 'node:path'
import { verifyAppRenderedTopology } from '../verify-rendered-topology'

const root = resolve(import.meta.dir, '../../..')

// docker compose config cold-starts in ~6 s on CI runners, past bun's 5 s test timeout, so it renders once in beforeAll
// and each test gets its own parsed copy to mutate
let renderedJson: string | undefined

function renderedTopology(): Record<string, unknown> {
  renderedJson ??= renderTopologyJson()

  return JSON.parse(renderedJson)
}

function renderTopologyJson(): string {
  const result = Bun.spawnSync({
    cmd: ['docker', 'compose', '-f', 'infra/app/compose.yml', 'config', '--format', 'json'],
    cwd: root,
    env: {
      ...process.env,
      BRAWLTOME_IMAGE_TAG: '0000000000000000000000000000000000000000',
      DISCORD_CLIENT_ID: '123456789012345678',
      POSTGRES_DATA_ROOT: '/srv/brawltome/postgres',
    },
    stdout: 'pipe',
    stderr: 'pipe',
  })

  expect(result.exitCode, result.stderr.toString()).toBe(0)

  return result.stdout.toString()
}

function services(topology: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return topology.services as Record<string, Record<string, unknown>>
}

function siteLabels(topology: Record<string, unknown>): Record<string, string> {
  return services(topology).site.labels as Record<string, string>
}

const siteRuleLabel = 'traefik.http.routers.brawltome-site.rule'

describe('rendered application topology', () => {
  beforeAll(() => {
    renderedTopology()
  }, 60_000)

  test('accepts the exact rollout with site as the only service routed from compose', () => {
    expect(verifyAppRenderedTopology(renderedTopology())).toEqual([])
  })

  test('rejects collision-prone legacy runtime service names', () => {
    const topology = renderedTopology()
    const current = services(topology)

    current['legacy-api'] = current.api

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([expect.stringContaining('services must be exactly')]),
    )
  })

  test('rejects preview web origins after final public cutover', () => {
    const topology = renderedTopology()
    const environment = services(topology).api.environment as Record<string, string>

    environment.CORS_ORIGIN = 'https://preview.brawltome.app'
    environment.WEB_ORIGIN = 'https://preview.brawltome.app'

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'api must allow only the final public web origin',
        'api must use the final public web origin',
      ]),
    )
  })

  test('rejects an api without a readable minimum desktop version', () => {
    for (const value of [undefined, 'latest', '0.2']) {
      const topology = renderedTopology()
      const environment = services(topology).api.environment as Record<string, string | undefined>

      environment.DESKTOP_MINIMUM_VERSION = value

      expect(verifyAppRenderedTopology(topology)).toContain('api must name the oldest desktop app it serves')
    }
  })

  test.each([
    [
      'BRAWLHALLA_V1_REQUEST_LIMIT',
      '1',
      'operations-worker must retain the V1 safety ceiling of 1800 requests per five minutes',
    ],
    ['LEADERBOARD_PAGE_DEPTH', '1', 'operations-worker must retain adaptive leaderboard depth 20'],
    ['LEADERBOARD_INTERVAL_MS', '3600000', 'operations-worker must retain 15-minute leaderboard cadence'],
    ['OPERATIONS_TOTAL_CONCURRENCY', '3', 'operations-worker must retain six total operation slots'],
    ['OPERATIONS_INTERACTIVE_RESERVATION', '2', 'operations-worker must retain one reserved interactive slot'],
    ['OPERATIONS_INTERACTIVE_CONCURRENCY', '1', 'operations-worker must retain two interactive operation slots'],
    ['OPERATIONS_LEADERBOARD_CONCURRENCY', '1', 'operations-worker must retain four leaderboard operation slots'],
    ['SOURCE_BACKGROUND_HEADROOM', '31', 'operations-worker must retain 30 source units of on-demand headroom'],
    ['SOURCE_UNAVAILABLE_RETRY_MS', '1000', 'operations-worker must retain the 60-second source outage deferral'],
  ] as const)('rejects independent %s rollout drift', (variable, value, violation) => {
    const topology = renderedTopology()
    const workerEnvironment = services(topology)['operations-worker'].environment as Record<string, string>

    workerEnvironment[variable] = value
    expect(verifyAppRenderedTopology(topology)).toContain(violation)
  })

  test('rejects Discord activation, public exposure, and extra networks', () => {
    const topology = renderedTopology()
    const current = services(topology)

    current['discord-bot'] = { networks: { application: null } }
    current.api.ports = [{ published: '3000', target: 3000 }]
    current['operations-worker'].labels = { 'Traefik.enable': 'true' }
    const networks = topology.networks as Record<string, unknown>

    networks.public = { external: true, name: 'dokploy-network' }

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('services must be exactly'),
        expect.stringContaining('networks must be exactly'),
        'api must not publish ports',
        'operations-worker must not have Traefik labels beyond retry and health checks',
      ]),
    )
  })

  test('allows only retry and health check tuning of the routes Dokploy owns', () => {
    const topology = renderedTopology()
    const current = services(topology)

    expect(Object.keys(current.api.labels as Record<string, string>)).toContain(
      'traefik.http.services.compose-program-virtual-microchip-uqxbrw-11-websecure.loadbalancer.healthcheck.path',
    )

    for (const label of [
      'traefik.enable',
      'traefik.http.routers.brawltome.rule',
      'traefik.http.services.brawltome.loadbalancer.server.port',
      'traefik.http.middlewares.brawltome.headers.customrequestheaders.x-forwarded-for',
    ]) {
      current.api.labels = { ...(current.api.labels as Record<string, string>), [label]: 'x' }

      expect(verifyAppRenderedTopology(topology)).toContain(
        'api must not have Traefik labels beyond retry and health checks',
      )

      const { [label]: _removed, ...approved } = current.api.labels as Record<string, string>

      current.api.labels = approved
    }

    expect(verifyAppRenderedTopology(topology)).toEqual([])
  })

  test('routes all of brawltome.app to site, above the Dokploy host rule', () => {
    const labels = siteLabels(renderedTopology())

    expect(labels).toEqual({
      'traefik.docker.network': 'dokploy-network',
      'traefik.enable': 'true',
      'traefik.http.middlewares.brawltome-site-retry.retry.attempts': '3',
      'traefik.http.routers.brawltome-site-http.rule': 'Host(`brawltome.app`)',
      'traefik.http.routers.brawltome-site-http.priority': '1000',
      'traefik.http.routers.brawltome-site-http.entrypoints': 'web',
      'traefik.http.routers.brawltome-site-http.service': 'brawltome-site',
      'traefik.http.routers.brawltome-site-http.middlewares': 'brawltome-site-https',
      'traefik.http.middlewares.brawltome-site-https.redirectscheme.scheme': 'https',
      'traefik.http.middlewares.brawltome-site-https.redirectscheme.permanent': 'true',
      'traefik.http.routers.brawltome-site.middlewares': 'brawltome-site-retry',
      'traefik.http.services.brawltome-site.loadbalancer.healthcheck.interval': '2s',
      'traefik.http.services.brawltome-site.loadbalancer.healthcheck.path': '/health/serving',
      'traefik.http.services.brawltome-site.loadbalancer.healthcheck.timeout': '1s',
      'traefik.http.routers.brawltome-site.entrypoints': 'websecure',
      'traefik.http.routers.brawltome-site.priority': '1000',
      [siteRuleLabel]: 'Host(`brawltome.app`)',
      'traefik.http.routers.brawltome-site.service': 'brawltome-site',
      'traefik.http.routers.brawltome-site.tls.certresolver': 'letsencrypt',
      'traefik.http.services.brawltome-site.loadbalancer.server.port': '3000',
    })
  })

  test.each([
    ['a widened rule', siteRuleLabel, 'Host(`brawltome.app`) || PathPrefix(`/`)'],
    ['a lower priority', 'traefik.http.routers.brawltome-site.priority', '1'],
    ['a plain http entrypoint', 'traefik.http.routers.brawltome-site.entrypoints', 'web'],
    ['an extra router', 'traefik.http.routers.brawltome-site-extra.rule', 'PathPrefix(`/`)'],
    ['an extra middleware', 'traefik.http.middlewares.brawltome-site.headers.customrequestheaders.x', 'y'],
    [
      'a redirect that is not permanent',
      'traefik.http.middlewares.brawltome-site-https.redirectscheme.permanent',
      'false',
    ],
    ['a serving check on another path', 'traefik.http.services.brawltome-site.loadbalancer.healthcheck.path', '/'],
  ])('rejects site routing drift: %s', (_drift, label, value) => {
    const topology = renderedTopology()

    services(topology).site.labels = { ...siteLabels(topology), [label]: value }

    expect(verifyAppRenderedTopology(topology)).toContain('site labels must match the approved router exactly')
  })

  test('rejects a site without its router', () => {
    const topology = renderedTopology()

    delete services(topology).site.labels

    expect(verifyAppRenderedTopology(topology)).toContain('site labels must match the approved router exactly')
  })

  test('keeps the Dokploy network on site only and external', () => {
    const topology = renderedTopology()
    const current = services(topology)
    const worker = current['operations-worker']
    const networks = topology.networks as Record<string, Record<string, unknown>>

    worker.networks = { ...(worker.networks as Record<string, unknown>), 'dokploy-network': null }
    current.api.networks = { ...(current.api.networks as Record<string, unknown>), 'dokploy-network': null }
    networks['dokploy-network'] = { name: 'dokploy-network' }

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'operations-worker networks must match the approved topology',
        'api networks must match the approved topology',
        'dokploy-network must be external network dokploy-network',
      ]),
    )
  })

  test('rejects site secret, network, health, hardening, and runtime drift', () => {
    const topology = renderedTopology()
    const site = services(topology).site
    const environment = site.environment as Record<string, string>
    const healthcheck = site.healthcheck as Record<string, unknown>

    site.secrets = [{ source: 'runtime_database_url', target: '/run/secrets/runtime_database_url' }]
    site.networks = { application: null, 'dokploy-network': null, observability: null }
    healthcheck.test = ['CMD', 'bun', '-e', "await fetch('http://localhost:3000/privacy')"]
    site.read_only = false
    site.cap_drop = []
    site.depends_on = {}
    site.stop_grace_period = '1s'
    environment.INTERNAL_API_URL = 'https://api.brawltome.app'
    environment.GAME_FILES_URL = 'https://game.brawltome.app'
    site.image = `ghcr.io/nicktacke/brawltome-api:${'0'.repeat(40)}`
    site.deploy = { replicas: 2 }

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'site secrets must match approved attachments exactly',
        'site networks must match the approved topology',
        'site health check must use /health/live',
        'site root filesystem must remain read-only',
        'site must drop all capabilities',
        'site dependencies must match the approved topology',
        'site must retain stop grace period 20s',
        'site must use the internal API origin for server calls',
        "site must get the Learn page's game from a patch at game.brawltome.app",
        'site must use image ghcr.io/nicktacke/brawltome-site tagged with the release commit',
        'site must have exactly one replica',
        'site must retain bounded memory and PID resources',
      ]),
    )
  })

  test('rejects quota, secret, image, and storage drift', () => {
    const topology = renderedTopology()
    const current = services(topology)
    const workerEnvironment = current['operations-worker'].environment as Record<string, string>
    const postgresBuild = current.postgres.build as Record<string, string>
    const secrets = topology.secrets as Record<string, unknown>

    workerEnvironment.BRAWLHALLA_V1_REQUEST_LIMIT = '150'
    workerEnvironment.OPERATIONS_TOTAL_CONCURRENCY = '1'
    postgresBuild.target = 'api'
    current.postgres.volumes = [{ source: '/', target: '/var/lib/postgresql/data', type: 'bind' }]
    current.api.secrets = []
    current.site.image = 'ghcr.io/nicktacke/brawltome-site:latest'
    current.api.build = { target: 'api' }
    secrets.extra = { file: '/tmp/extra' }

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('secrets must be exactly'),
        'api secrets must match approved attachments exactly',
        'operations-worker must retain the V1 safety ceiling of 1800 requests per five minutes',
        'operations-worker must retain six total operation slots',
        'postgres must use build target postgres',
        'site must use image ghcr.io/nicktacke/brawltome-site tagged with the release commit',
        'api must not be built on the server',
        'postgres must bind only the approved data filesystem',
      ]),
    )
  })

  test('rejects pgBackRest secrets mounted where pgBackRest does not read them', () => {
    const topology = renderedTopology()
    const postgresSecrets = services(topology).postgres.secrets as Array<{ source: string; target: string }>
    const repository = postgresSecrets.find((secret) => secret.source === 'pgbackrest_repo')

    if (!repository) {
      throw new Error('postgres has no pgbackrest_repo secret')
    }

    repository.target = '/run/secrets/pgbackrest_repo'

    expect(verifyAppRenderedTopology(topology)).toContain('postgres secrets must match approved attachments exactly')
  })

  test('rejects an image from a lookalike registry', () => {
    const topology = renderedTopology()
    const current = services(topology)

    current.site.image = `ghcrXio/nicktacke/brawltome-site:${'a'.repeat(40)}`

    expect(verifyAppRenderedTopology(topology)).toContain(
      'site must use image ghcr.io/nicktacke/brawltome-site tagged with the release commit',
    )
  })

  test('rejects hardening, raw-secret, and secret-shadowing drift', () => {
    const topology = renderedTopology()
    const current = services(topology)

    current.api.cap_add = ['SYS_ADMIN']
    current.api.cap_drop = []
    current.api.command = ['printenv']
    current.api.privileged = true
    current.api.user = '0:0'
    const apiEnvironment = current.api.environment as Record<string, string>

    apiEnvironment.DATABASE_URL = 'raw-secret'
    current.api.tmpfs = ['/run:rw']
    current['operations-worker'].labels = 'traefik.enable=true'
    current['operations-worker'].volumes = [{ source: '/', target: '/run/secrets', type: 'bind' }]

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'api must not add capabilities',
        'api must drop all capabilities',
        'api must not override the image user',
        'api must not set privileged mode',
        'api must not override the image command or entrypoint',
        'api must not receive raw secret environment variables',
        'api tmpfs must not shadow secret targets',
        'operations-worker labels must be an object',
        'operations-worker must not add volumes',
      ]),
    )
  })

  test('rejects every secret that run-with-secrets.sh reads from a file when it is a plain variable', async () => {
    const script = await Bun.file(resolve(root, 'infra/app/run-with-secrets.sh')).text()
    const secretNames = [...script.matchAll(/^ +read_secret ([A-Z0-9_]+) /gm)].map((match) => match[1])

    const missedNames = secretNames.filter((secretName) => {
      const topology = renderedTopology()
      const apiEnvironment = services(topology).api.environment as Record<string, string>

      apiEnvironment[secretName] = 'raw-secret'

      return !verifyAppRenderedTopology(topology).includes('api must not receive raw secret environment variables')
    })

    expect(secretNames).toContain('DATABASE_URL')
    expect(missedNames).toEqual([])
  })

  test('rejects dependency, health, drain, and resource drift', () => {
    const topology = renderedTopology()
    const current = services(topology)
    const siteHealthcheck = current.site.healthcheck as Record<string, unknown>
    const workerDeploy = current['operations-worker'].deploy as Record<string, unknown>

    current.api.depends_on = {}
    siteHealthcheck.test = ['CMD', 'false']
    current.postgres.stop_grace_period = '1s'
    workerDeploy.resources = {}

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'api dependencies must match the approved topology',
        'site health check must use /health/live',
        'postgres must retain stop grace period 30s',
        'operations-worker must retain bounded memory and PID resources',
      ]),
    )
  })

  test('keeps site routable through an API or database outage by probing liveness, not readiness', () => {
    const topology = renderedTopology()
    const siteHealthcheck = services(topology).site.healthcheck as Record<string, unknown>

    siteHealthcheck.test = [
      'CMD',
      'bun',
      '-e',
      "const r = await fetch('http://localhost:3000/health/ready'); if (!r.ok) process.exit(1)",
    ]

    expect(verifyAppRenderedTopology(topology)).toContain('site health check must use /health/live')
  })

  test('rejects malformed service shapes and profile leakage', () => {
    const topology = renderedTopology()
    const current = topology.services as Record<string, unknown>
    const site = current.site as Record<string, unknown>

    current.api = null
    site.ports = {}

    expect(verifyAppRenderedTopology(topology)).toEqual(
      expect.arrayContaining(['api must be a service object', 'site must not publish ports']),
    )
  })
})

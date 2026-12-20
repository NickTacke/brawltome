import { describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { verifyRenderedTopology } from '../verify-rendered-topology'

const verifier = resolve(import.meta.dir, '../verify-rendered-topology.ts')

type FixtureService = {
  command?: string[]
  configs?: Array<{ target: string }>
  environment?: Record<string, string>
  image: string
  labels?: Record<string, string>
  networks: Record<string, null | { priority?: number }>
  ports?: unknown[]
  secrets?: Array<{ source: string; target: string }>
  tmpfs?: string[]
  user: string
  volumes?: Array<{ type?: string; source?: string; target: string; read_only?: boolean }>
}

type TopologyFixture = {
  networks: Record<string, { external: boolean; name: string }>
  secrets: Record<string, { file: string; name: string }>
  services: Record<string, FixtureService>
}

function validTopology(): TopologyFixture {
  const identities: Record<string, { image: string; user: string }> = {
    'alert-relay': {
      image: 'oven/bun:1.4.4-alpine@sha256:4cf82f5686b196504fe119db3fcd9185b191f82ece82c40680e597228ec6070a',
      user: '65534:65534',
    },
    alertmanager: {
      image: 'prom/alertmanager:v0.28.1@sha256:27c475db5fb156cab31d5c18a4251ac7ed567746a2483ff264516437a39b15ba',
      user: '65534:65534',
    },
    'blackbox-exporter': {
      image: 'prom/blackbox-exporter:v0.27.0@sha256:a50c4c0eda297baa1678cd4dc4712a67fdea713b832d43ce7fcc5f9bea05094d',
      user: '65534:65534',
    },
    grafana: {
      image: 'grafana/grafana-oss:12.1.1@sha256:a1701c2180249361737a99a01bc770db39381640e4d631825d38ff4535efa47d',
      user: '472:472',
    },
    loki: {
      image: 'grafana/loki:3.5.3@sha256:3165cecce301ce5b9b6e3530284b080934a05cd5cafac3d3d82edcb887b45ecd',
      user: '10001:10001',
    },
    'node-exporter': {
      image: 'prom/node-exporter:v1.9.1@sha256:d00a542e409ee618a4edc67da14dd48c5da66726bbd5537ab2af9c1dfc442c8a',
      user: '65534:65534',
    },
    'otel-collector': {
      image:
        'otel/opentelemetry-collector-contrib:0.158.0@sha256:c5918f78992ee73b0d6f0e599423ac5ec52dd5d9726733114d6eca53d5a32ed5',
      user: '10001:10001',
    },
    prometheus: {
      image: 'prom/prometheus:v3.5.0@sha256:63805ebb8d2b3920190daf1cb14a60871b16fd38bed42b857a3182bc621f4996',
      user: '65534:65534',
    },
    tempo: {
      image: 'grafana/tempo:2.8.2@sha256:0ef775495967cd5d7a6b2e146b6ea695d624803c8db8349fb8ce4164f719f9b7',
      user: '10001:10001',
    },
  }

  const networks = {
    application: { external: true, name: 'brawltome' },
    'dokploy-network': { external: true, name: 'dokploy-network' },
    notifications: { external: true, name: 'brawltome-notifications' },
    observability: { external: true, name: 'brawltome-observability' },
  }

  const service = (name: string, serviceNetworks: string[], secrets?: FixtureService['secrets']): FixtureService => {
    const identity = identities[name]

    if (!identity) {
      throw new Error(`unknown fixture service: ${name}`)
    }

    return {
      ...identity,
      networks: Object.fromEntries(serviceNetworks.map((network) => [network, null])),
      ...(secrets ? { secrets } : {}),
    }
  }

  return {
    networks,
    secrets: {
      discord_webhook_url: {
        file: '/var/lib/brawltome-observability-secrets/discord-webhook-url',
        name: 'brawltome-observability_discord_webhook_url',
      },
      grafana_admin_password: {
        file: '/var/lib/brawltome-observability-secrets/grafana-admin-password',
        name: 'brawltome-observability_grafana_admin_password',
      },
      healthchecks_ping_url: {
        file: '/var/lib/brawltome-observability-secrets/healthchecks-ping-url',
        name: 'brawltome-observability_healthchecks_ping_url',
      },
      metrics_scrape_secret: {
        file: '/var/lib/brawltome-observability-secrets/metrics-scrape-secret',
        name: 'brawltome-observability_metrics_scrape_secret',
      },
      otel_ingest_token: {
        file: '/var/lib/brawltome-observability-secrets/otel-ingest-token',
        name: 'brawltome-observability_otel_ingest_token',
      },
    },
    services: {
      'alert-relay': {
        ...service(
          'alert-relay',
          ['notifications', 'observability'],
          [
            { source: 'discord_webhook_url', target: '/run/secrets/discord_webhook_url' },
            { source: 'healthchecks_ping_url', target: '/run/secrets/healthchecks_ping_url' },
          ],
        ),
        networks: { notifications: null, observability: { priority: 100 } },
        volumes: [
          {
            type: 'bind',
            source: '/etc/dokploy/compose/project/code/infra/observability/alert-relay',
            target: '/app',
            read_only: true,
          },
          { type: 'bind', source: '/srv/brawltome-observability/alert-relay', target: '/state' },
        ],
      },
      alertmanager: service('alertmanager', ['observability']),
      'blackbox-exporter': service('blackbox-exporter', ['application']),
      grafana: {
        ...service('grafana', ['dokploy-network', 'observability']),
        environment: {
          GF_ANALYTICS_CHECK_FOR_UPDATES: 'false',
          GF_ANALYTICS_REPORTING_ENABLED: 'false',
          GF_AUTH_ANONYMOUS_ENABLED: 'false',
          GF_SECURITY_ADMIN_PASSWORD__FILE: '/run/secrets/grafana_admin_password',
          GF_SECURITY_COOKIE_SECURE: 'true',
          GF_SECURITY_DISABLE_GRAVATAR: 'true',
          GF_SERVER_ROOT_URL: 'https://observability.brawltome.app',
          GF_UNIFIED_ALERTING_ENABLED: 'false',
          GF_USERS_ALLOW_SIGN_UP: 'false',
        },
        labels: {
          'traefik.docker.network': 'dokploy-network',
          'traefik.enable': 'true',
          'traefik.http.routers.observability-web.entrypoints': 'web',
          'traefik.http.routers.observability-web.middlewares': 'redirect-to-https@file',
          'traefik.http.routers.observability-web.rule': 'Host(`observability.brawltome.app`)',
          'traefik.http.routers.observability-web.service': 'observability-web',
          'traefik.http.routers.observability-websecure.entrypoints': 'websecure',
          'traefik.http.routers.observability-websecure.rule': 'Host(`observability.brawltome.app`)',
          'traefik.http.routers.observability-websecure.service': 'observability-websecure',
          'traefik.http.routers.observability-websecure.tls.certresolver': 'letsencrypt',
          'traefik.http.services.observability-web.loadbalancer.server.port': '3000',
          'traefik.http.services.observability-websecure.loadbalancer.server.port': '3000',
        },
        secrets: [{ source: 'grafana_admin_password', target: '/run/secrets/grafana_admin_password' }],
      },
      loki: service('loki', ['observability']),
      'node-exporter': {
        ...service('node-exporter', ['observability']),
        command: [
          '--collector.disable-defaults',
          '--collector.filesystem',
          '--collector.filesystem.mount-points-include=^/storage/(prometheus|loki|tempo|postgres)$$',
          '--collector.textfile',
          '--collector.textfile.directory=/textfile',
        ],
        volumes: [
          ['/srv/brawltome-observability/prometheus', '/storage/prometheus'],
          ['/srv/brawltome-observability/loki', '/storage/loki'],
          ['/srv/brawltome-observability/tempo', '/storage/tempo'],
          ['/srv/brawltome-observability/backup-integrity', '/textfile'],
          ['/srv/brawltome/postgres', '/storage/postgres'],
        ].map(([source, target]) => ({ type: 'bind', source, target, read_only: true })),
      },
      'otel-collector': service(
        'otel-collector',
        ['application', 'observability'],
        [{ source: 'otel_ingest_token', target: '/run/secrets/otel_ingest_token' }],
      ),
      prometheus: service(
        'prometheus',
        ['application', 'observability'],
        [{ source: 'metrics_scrape_secret', target: '/run/secrets/metrics_scrape_secret' }],
      ),
      tempo: service('tempo', ['observability']),
    },
  }
}

describe('rendered Dokploy observability topology', () => {
  test('accepts the exact post-domain-injection topology', () => {
    expect(verifyRenderedTopology(validTopology())).toEqual([])
  })

  test("accepts Dokploy's injected project default network on grafana only", () => {
    const topology = validTopology() as TopologyFixture & { networks: Record<string, unknown> }

    topology.networks.default = { name: 'brawltome-observability-bc1eng_default' }
    topology.services.grafana.networks.default = null
    expect(verifyRenderedTopology(topology)).toEqual([])
  })

  test('rejects the default network on other services or as an external network', () => {
    const onPrometheus = validTopology() as TopologyFixture & { networks: Record<string, unknown> }

    onPrometheus.networks.default = { name: 'brawltome-observability-bc1eng_default' }
    onPrometheus.services.grafana.networks.default = null
    onPrometheus.services.prometheus.networks.default = null

    expect(verifyRenderedTopology(onPrometheus)).toEqual(
      expect.arrayContaining(['prometheus networks must be exactly: application, observability']),
    )

    const external = validTopology() as TopologyFixture & { networks: Record<string, unknown> }

    external.networks.default = { external: true, name: 'brawltome' }
    external.services.grafana.networks.default = null
    expect(verifyRenderedTopology(external)).not.toEqual([])
  })

  test('rejects exposure and network drift introduced after source rendering', () => {
    const topology = validTopology()

    topology.services.prometheus.networks.public = null
    topology.services.prometheus.labels = { 'traefik.enable': 'true' }
    topology.services.grafana.ports = [{ published: '3000', target: 3000 }]
    topology.services['node-exporter'].volumes = [{ target: '/textfile', read_only: false }]
    topology.services['node-exporter'].command?.push('--collector.systemd')
    topology.networks.observability.name = 'local-project-bridge'

    expect(verifyRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'prometheus networks must be exactly: application, observability',
        'prometheus must not have Traefik labels',
        'grafana must not publish ports',
        'node-exporter command must match the approved collector set exactly',
        'node-exporter volumes must match the approved read-only host paths exactly',
        'observability must be external network brawltome-observability',
      ]),
    )
  })

  test('rejects route, authentication, service, and application-network drift', () => {
    const topology = validTopology()
    const grafana = topology.services.grafana

    if (!grafana.labels || !grafana.environment) {
      throw new Error('invalid test fixture')
    }

    grafana.labels['traefik.docker.network'] = 'default'
    grafana.labels['traefik.http.routers.observability-web.rule'] = 'Host(`wrong.example`)'
    grafana.labels['traefik.http.services.observability-web.loadbalancer.server.port'] = '9090'
    grafana.environment.GF_SECURITY_COOKIE_SECURE = 'false'
    topology.services.extra = { image: 'extra', networks: {}, user: '0:0' }

    const violations = verifyRenderedTopology(topology, 'expected-application-network')

    expect(violations).toEqual(
      expect.arrayContaining([
        expect.stringContaining('services must be exactly'),
        'application must be external network expected-application-network',
        'Grafana Traefik labels must match the approved HTTPS route exactly',
        'Grafana environment must match the approved authentication configuration exactly',
      ]),
    )
  })

  test('rejects malformed services, labels, ports, and extra networks', () => {
    const topology = validTopology() as unknown as Record<string, Record<string, unknown>>
    const services = topology.services as Record<string, unknown>
    const networks = topology.networks as Record<string, unknown>

    services.alertmanager = null
    const prometheus = services.prometheus as Record<string, unknown>
    const tempo = services.tempo as Record<string, unknown>

    prometheus.labels = 'traefik.enable=true'
    tempo.ports = {}
    networks.public = { external: true, name: 'public' }

    expect(verifyRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('networks must be exactly'),
        'alertmanager must be a service object',
        'prometheus labels must be a string map',
        'tempo must not publish ports',
      ]),
    )
  })

  test('rejects removed authentication and admin-secret protections', () => {
    const topology = validTopology()
    const grafana = topology.services.grafana

    if (!grafana.environment) {
      throw new Error('invalid test fixture')
    }

    Reflect.deleteProperty(grafana.environment, 'GF_AUTH_ANONYMOUS_ENABLED')
    Reflect.deleteProperty(grafana.environment, 'GF_USERS_ALLOW_SIGN_UP')
    grafana.environment.GF_AUTH_PROXY_ENABLED = 'true'
    grafana.secrets = []
    topology.secrets.grafana_admin_password.file = '/tmp/password'
    topology.secrets.extra = { file: '/tmp/extra', name: 'extra' }

    expect(verifyRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('secrets must be exactly'),
        'Grafana environment must match the approved authentication configuration exactly',
        'grafana secrets must match the approved attachments exactly',
        'grafana_admin_password must use the approved host secret file',
      ]),
    )
  })

  test('rejects image, user, and canonicalized secret-shadowing mount drift', () => {
    const topology = validTopology()

    topology.services.grafana.image = 'attacker/image:latest'
    topology.services.grafana.user = '0:0'
    topology.services.grafana.volumes = [{ target: '/tmp/../run' }]
    topology.services.prometheus.configs = [{ target: '/run/secrets/../secrets' }]
    topology.services['alert-relay'].tmpfs = ['/run/./secrets:rw']

    expect(verifyRenderedTopology(topology)).toEqual(
      expect.arrayContaining([
        'grafana must use the approved pinned image',
        'grafana must use the approved unprivileged user',
        'grafana mounts must not shadow approved secret targets',
        'prometheus mounts must not shadow approved secret targets',
        'alert-relay mounts must not shadow approved secret targets',
      ]),
    )
  })

  test('rejects alert relay mounts beyond its read-only code and state directory', () => {
    const topology = validTopology()

    topology.services['alert-relay'].volumes?.push({ type: 'bind', source: '/', target: '/host' })

    expect(verifyRenderedTopology(topology)).toContain(
      'alert-relay volumes must be exactly its read-only code and the state directory',
    )

    const writableCode = validTopology()
    const code = writableCode.services['alert-relay'].volumes?.[0]

    if (code) {
      code.read_only = false
    }

    expect(verifyRenderedTopology(writableCode)).toContain(
      'alert-relay volumes must be exactly its read-only code and the state directory',
    )
  })

  test('rejects an alert relay whose primary network could be the notifications overlay', () => {
    const message = 'alert-relay must give the observability network a higher priority than notifications'
    const unprioritized = validTopology()

    unprioritized.services['alert-relay'].networks = { notifications: null, observability: null }
    expect(verifyRenderedTopology(unprioritized)).toContain(message)

    const inverted = validTopology()

    inverted.services['alert-relay'].networks = { notifications: { priority: 200 }, observability: { priority: 100 } }
    expect(verifyRenderedTopology(inverted)).toContain(message)
    expect(verifyRenderedTopology(validTopology())).not.toContain(message)
  })

  test('rejects widened and case-variant Traefik routes', () => {
    const topology = validTopology()
    const labels = topology.services.grafana.labels

    if (!labels) {
      throw new Error('invalid test fixture')
    }

    labels['traefik.http.routers.observability-web.rule'] =
      'Host(`observability.brawltome.app`) || Host(`evil.example`)'

    labels['Traefik.http.routers.evil.rule'] = 'Host(`evil.example`)'

    expect(verifyRenderedTopology(topology)).toContain(
      'Grafana Traefik labels must match the approved HTTPS route exactly',
    )
  })

  test('exposes a failing stdin CLI for deployment gates', () => {
    const result = spawnSync('bun', [verifier], {
      input: JSON.stringify({ services: {} }),
      encoding: 'utf8',
    })

    expect(result.status).toBe(1)
    expect(result.stderr).toContain('rendered-topology: services must be exactly')
  })
})

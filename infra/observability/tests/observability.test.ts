import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'

const root = resolve(import.meta.dir, '../../..')
const deploy = (...parts: string[]) => resolve(root, 'infra/observability', ...parts)
const read = (...parts: string[]) => readFileSync(deploy(...parts), 'utf8')

const requiredAlerts = [
  'Watchdog',
  'RuntimeMetricsTargetDown',
  'RuntimeNotReady',
  'WorkerHeartbeatStale',
  'OldestRunnableJobDelayed',
  'ReplayQueueStuck',
  'ScheduleMaterializationLate',
  'WorkerPlannerFailing',
  'NewDeadLetters',
  'RankedCoverageDeadLettersElevated',
  'RefreshFailuresElevated',
  'BrawlhallaSourceUnavailable',
  'HttpLatencyHigh',
  'HttpErrorRateHigh',
  'PostgresBackupIntegrityFailed',
  'PostgresWalArchiveFailing',
  'PostgresBackupStale',
  'PostgresRestoreTestFailed',
  'TelemetryStorageNearQuota',
  'PostgresDiskSpaceLow',
  'FilesystemSpaceCritical',
] as const

const legacyDimension = ['gene', 'ration'].join('')
const legacyScriptPrefix = ['v', '3', ':'].join('')

const persistentQuotas = {
  prometheus: 'OBSERVABILITY_METRICS_QUOTA_BYTES',
  loki: 'OBSERVABILITY_LOGS_QUOTA_BYTES',
  tempo: 'OBSERVABILITY_TRACES_QUOTA_BYTES',
} as const

function dashboard(name: string) {
  return JSON.parse(read('grafana', 'dashboards', `${name}.json`)) as {
    panels: Array<{ title: string; targets?: Array<{ expr?: string }> }>
  }
}

describe('observability deployment contract', () => {
  test('exposes fail-closed observability operator commands', () => {
    const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>
    }

    expect(packageJson.scripts?.['infra:app:check']).toContain('infra/app/verify-rendered-topology.ts')
    expect(packageJson.scripts?.['infra:app:storage-preflight']).toBe('sh infra/app/storage/verify-postgres-mount.sh')
    expect(packageJson.scripts?.['infra:observability:check']).toContain('sh infra/observability/validate.sh')
    expect(packageJson.scripts?.['infra:observability:deploy']).toBe('bash infra/observability/deploy-via-dokploy.sh')

    expect(
      Object.keys(packageJson.scripts ?? {}).some(
        (name) => name.startsWith('observability:') || name.startsWith(legacyScriptPrefix),
      ),
    ).toBe(false)

    const deploymentScript = read('deploy-via-dokploy.sh')

    expect(deploymentScript).toContain('curl --silent --show-error --fail-with-body --config -')
    expect(deploymentScript).toContain('compose.getConvertedCompose')

    expect(deploymentScript.indexOf('bun infra/observability/verify-rendered-topology.ts')).toBeLessThan(
      deploymentScript.indexOf('api_post compose.deploy'),
    )

    expect(Bun.spawnSync(['bash', '-n', deploy('deploy-via-dokploy.sh')]).exitCode).toBe(0)
  })

  test('uses pinned dedicated services with resource and security limits', async () => {
    const compose = Bun.spawnSync({
      cmd: ['docker', 'compose', '-f', deploy('compose.yml'), 'config', '--format', 'json'],
      cwd: root,
      env: {
        ...process.env,
        OBSERVABILITY_DATA_ROOT: '/srv/brawltome-observability',
        OBSERVABILITY_METRICS_QUOTA_BYTES: '1000000000',
        OBSERVABILITY_LOGS_QUOTA_BYTES: '1000000000',
        OBSERVABILITY_TRACES_QUOTA_BYTES: '1000000000',
        PROMETHEUS_RETENTION_SIZE: '800MB',
        BRAWLTOME_NETWORK_NAME: 'brawltome',
        DISCORD_WEBHOOK_URL_FILE: '/run/owner-secrets/discord-webhook-url',
        HEALTHCHECKS_PING_URL_FILE: '/run/owner-secrets/healthchecks-ping-url',
        METRICS_SCRAPE_SECRET_FILE: '/run/owner-secrets/metrics-scrape-secret',
        OTEL_INGEST_TOKEN_FILE: '/run/owner-secrets/otel-ingest-token',
        GRAFANA_ADMIN_PASSWORD_FILE: '/run/owner-secrets/grafana-admin-password',
      },
      stdout: 'pipe',
      stderr: 'pipe',
    })

    expect(compose.exitCode, compose.stderr.toString()).toBe(0)

    const rendered = JSON.parse(compose.stdout.toString()) as {
      networks?: Record<string, unknown>
      services: Record<
        string,
        {
          image?: string
          environment?: Record<string, string>
          command?: string[]
          deploy?: {
            resources?: {
              limits?: { cpus?: number; memory?: string; pids?: number }
            }
          }
          security_opt?: string[]
          ports?: Array<{
            host_ip?: string
            mode?: string
            protocol?: string
            published?: string
            target?: number
          }>
          networks?: Record<string, unknown>
          volumes?: Array<{
            type?: string
            source?: string
            target?: string
            read_only?: boolean
          }>
        }
      >
    }

    const expected = [
      'alert-relay',
      'alertmanager',
      'blackbox-exporter',
      'grafana',
      'loki',
      'node-exporter',
      'otel-collector',
      'prometheus',
      'tempo',
    ]

    const expectedNetworks: Record<string, string[]> = {
      'alert-relay': ['notifications', 'observability'],
      alertmanager: ['observability'],
      'blackbox-exporter': ['application'],
      grafana: ['dokploy-network', 'observability'],
      loki: ['observability'],
      'node-exporter': ['observability'],
      'otel-collector': ['application', 'observability'],
      prometheus: ['application', 'observability'],
      tempo: ['observability'],
    }

    expect(Object.keys(rendered.services).sort()).toEqual(expected)
    expect(JSON.stringify(rendered)).not.toContain('merlynx')
    for (const [name, service] of Object.entries(rendered.services)) {
      expect(service.image, `${name} image must be version-pinned`).toMatch(/:v?\d/)
      expect(service.deploy?.resources?.limits?.cpus, `${name} CPU limit`).toBeGreaterThan(0)
      expect(service.deploy?.resources?.limits?.memory, `${name} memory limit`).toBeTruthy()
      expect(service.deploy?.resources?.limits?.pids, `${name} PID limit`).toBeGreaterThan(0)
      expect(service.security_opt, `${name} no-new-privileges`).toContain('no-new-privileges:true')
      expect(service.ports ?? [], `${name} must not publish host ports`).toHaveLength(0)
      if (name === 'grafana') {
        expect(service.environment?.GF_SECURITY_COOKIE_SECURE).toBe('true')
        expect(service.environment?.GF_SERVER_ROOT_URL).toBe('https://observability.brawltome.app')
      }

      expect(Object.keys(service.networks ?? {}).sort(), `${name} network membership`).toEqual(expectedNetworks[name])
    }

    expect(rendered.networks).toMatchObject({
      application: { external: true, name: 'brawltome' },
      'dokploy-network': { external: true, name: 'dokploy-network' },
      notifications: { external: true, name: 'brawltome-notifications' },
      observability: { external: true, name: 'brawltome-observability' },
    })

    const nodeExporter = rendered.services['node-exporter']

    expect(nodeExporter?.command).toEqual([
      '--collector.disable-defaults',
      '--collector.filesystem',
      '--collector.filesystem.mount-points-include=^/storage/(prometheus|loki|tempo|postgres)$$',
      '--collector.textfile',
      '--collector.textfile.directory=/textfile',
    ])

    expect(nodeExporter?.volumes).toContainEqual(
      // newer compose leaves out the bind defaults, so only the mount itself is checked
      expect.objectContaining({
        type: 'bind',
        source: '/srv/brawltome/postgres',
        target: '/storage/postgres',
        read_only: true,
      }),
    )

    expect(nodeExporter?.volumes).toContainEqual(
      expect.objectContaining({
        type: 'bind',
        source: '/srv/brawltome-observability/backup-integrity',
        target: '/textfile',
        read_only: true,
      }),
    )
  }, 20_000)

  test('fixes retention and requires explicit quota-backed mounts', () => {
    const compose = read('compose.yml')
    const prometheus = read('prometheus', 'prometheus.yml')
    const loki = read('loki', 'loki.yml')
    const tempo = read('tempo', 'tempo.yml')

    expect(compose).toContain('--storage.tsdb.retention.time=30d')
    expect(compose).toContain('--storage.tsdb.retention.size=')
    expect(loki).toContain('retention_period: 720h')
    expect(tempo).toContain('block_retention: 168h')
    expect(prometheus).toContain('rules/alerts.yml')
    for (const [service, quota] of Object.entries(persistentQuotas)) {
      expect(compose).toContain(`${service}:`)
      expect(compose).toContain(quota)
    }

    expect(read('storage', 'verify-quota-mounts.sh')).toContain('findmnt')
  })

  test('scrapes application metrics and probes dependency readiness', () => {
    const config = parse(read('prometheus', 'prometheus.yml')) as {
      scrape_configs: Array<{
        job_name: string
        static_configs: Array<{
          targets: string[]
          labels?: Record<string, string>
        }>
      }>
    }

    const job = (name: string) => config.scrape_configs.find(({ job_name }) => job_name === name)?.static_configs

    expect(job('api')).toEqual([{ targets: ['api:3000'], labels: { runtime: 'api' } }])

    expect(job('operations-worker')).toEqual([
      {
        targets: ['operations-worker:3001'],
        labels: { runtime: 'operations-worker' },
      },
    ])

    expect(job('web')).toEqual([{ targets: ['web:3000'], labels: { runtime: 'web' } }])
    expect(job('discord')).toBeUndefined()
    expect(job('availability')).toBeUndefined()

    expect(job('readiness')).toEqual([
      { targets: ['http://api:3000/health/ready'], labels: { runtime: 'api' } },
      {
        targets: ['http://operations-worker:3001/health/ready'],
        labels: { runtime: 'operations-worker' },
      },
    ])
  })

  test('provisions every required low-cardinality alert and firing/recovery evidence', () => {
    const rules = read('prometheus', 'rules', 'alerts.yml')
    const evidence = read('prometheus', 'tests', 'alerts.test.yml')

    const declaredAlerts = Array.from(rules.matchAll(/^\s+- alert: (\S+)$/gm), ([, alert]) => alert)

    // PostgresDiskSpaceLow is declared once per severity tier
    expect([...new Set(declaredAlerts)]).toEqual([...requiredAlerts])
    for (const alert of requiredAlerts) {
      expect(evidence).toContain(`alertname: ${alert}`)
    }

    expect(rules).not.toMatch(/\b(request_id|trace_id|job_id|operation_id|user_id|guild_id)\b/)
    for (const aggregation of ['max by (runtime)', 'sum by (runtime, le)', 'sum by (runtime)', 'max by (work_class)']) {
      expect(rules).toContain(aggregation)
    }

    const alertmanager = read('alertmanager', 'alertmanager.yml')

    expect(alertmanager).toContain('url: http://alert-relay:8080/alertmanager')
    expect(alertmanager).not.toContain('discord_configs')
    expect(alertmanager).toContain('send_resolved: true')
    expect(alertmanager).toContain('group_by: [alertname, severity, runtime, kind, work_class, mountpoint]')
    expect(alertmanager).toContain('group_wait: 30s')
    expect(alertmanager).toContain('group_interval: 5m')
    expect(alertmanager).toContain('repeat_interval: 12h')
    expect(alertmanager).not.toContain(`Labels.${legacyDimension}`)

    expect(rules).toContain(
      'refresh_failures_total{failure_category!~"admission_deferred|source_unavailable",kind!~"statistics-(ranked|lifetime)-collection"}',
    )

    expect(rules).toContain('schedule_lateness_ms{kind!="leaderboard-deep-crawl"}')
    expect(read('prometheus', 'prometheus.yml')).toContain('/run/secrets/metrics_scrape_secret')
    expect(read('prometheus', 'prometheus.yml')).not.toContain('internal_api_secret')
    expect(read('otel-collector', 'config.yml')).toContain('filename: /run/secrets/otel_ingest_token')
  })

  test('keeps the paging contract: critical pages, warning only shows on the board, every alert has a runbook', () => {
    const rules = parse(read('prometheus', 'rules', 'alerts.yml')) as {
      groups: Array<{
        rules: Array<{ alert: string; labels: { severity: string }; annotations: Record<string, string> }>
      }>
    }

    const runbook = readFileSync(resolve(root, 'docs/operations/alerts.md'), 'utf8')
    const anchors = new Set(Array.from(runbook.matchAll(/^### (\S+)$/gm), ([, heading]) => heading?.toLowerCase()))
    const severities = new Map<string, string[]>()

    for (const rule of rules.groups.flatMap((group) => group.rules)) {
      expect(['critical', 'warning', 'none'], `${rule.alert} severity`).toContain(rule.labels.severity)
      severities.set(rule.alert, [...(severities.get(rule.alert) ?? []), rule.labels.severity])
      const anchor = rule.alert.toLowerCase()

      expect(rule.annotations.runbook_url).toBe(
        `https://github.com/NickTacke/brawltome/blob/master/docs/operations/alerts.md#${anchor}`,
      )

      expect(anchors.has(anchor), `docs/operations/alerts.md documents ${rule.alert}`).toBe(true)
    }

    expect(severities.get('NewDeadLetters')).toEqual(['warning'])
    expect(severities.get('BrawlhallaSourceUnavailable')).toEqual(['warning'])
    expect(severities.get('Watchdog')).toEqual(['none'])
    expect(severities.has('SourceQuotaNearLimit')).toBe(false)
  })

  test('adds up dead letter cohorts after removing the api and worker duplicates', () => {
    const operations = dashboard('operations')
    const panel = operations.panels.find(({ title }) => title === 'Dead letters')

    // both runtimes report the same gauge: max removes the duplicate per cohort, then sum adds the cohorts up
    expect(panel?.targets?.map(({ expr }) => expr)).toEqual([
      'sum by (work_class, kind, reason) (max by (work_class, kind, reason, cohort) (operation_dead_letters))',
    ])
  })

  test('provisions dashboards for every issue-219 operational view', () => {
    const operations = dashboard('operations')
    const http = dashboard('http-health')
    const telemetry = dashboard('telemetry-storage')
    const titles = [...operations.panels, ...http.panels, ...telemetry.panels].map(({ title }) => title)

    const queries = [...operations.panels, ...http.panels, ...telemetry.panels]
      .flatMap(({ targets = [] }) => targets.map(({ expr = '' }) => expr))
      .join('\n')

    for (const title of [
      'Runtime readiness',
      'Worker heartbeat age',
      'Oldest runnable job',
      'Schedule lateness',
      'Dead letters',
      'Source quota use',
      'HTTP p95 latency',
      'HTTP 5xx rate',
    ]) {
      expect(titles).toContain(title)
    }

    expect(queries).not.toContain(legacyDimension)
    for (const metric of [
      'probe_success',
      'worker_heartbeat_timestamp_seconds',
      'operation_oldest_pending_age_ms',
      'schedule_lateness_ms',
      'operation_dead_letters',
      'source_quota_used',
      'http_server_duration_ms_bucket',
      'http_server_requests_total',
    ]) {
      expect(queries).toContain(metric)
    }
  })

  test('product health dashboard covers every friction question', async () => {
    const dashboard = JSON.parse(await Bun.file('infra/observability/grafana/dashboards/product-health.json').text())

    expect(dashboard.uid).toBe('brawltome-product-health')
    const exprs = JSON.stringify(dashboard.panels)

    for (const metric of [
      'analytics_searches_total',
      'analytics_search_latency_ms',
      'analytics_profile_views_total',
      'analytics_refresh_wait_ms',
      'analytics_refresh_states_total',
      'analytics_web_vitals',
      'analytics_client_errors_total',
      'analytics_trpc_failures_total',
      'analytics_deadends_total',
      'analytics_pageviews_total',
      'analytics_feature_use_total',
      'analytics_events_dropped_total',
      'player_name_verification_backlog',
      'discord_interactions_total',
    ]) {
      expect(exprs).toContain(metric)
    }

    expect(exprs).toContain('analytics.search.performed')

    const targets = dashboard.panels.flatMap((panel: { targets?: Array<{ expr?: string }> }) => panel.targets ?? [])
    const searchLogs = targets.find((target: { expr?: string }) => target.expr?.includes('analytics.search.performed'))

    // the old site logged searches itself, the new one has the api log them
    expect(searchLogs.expr).toContain('{service_name=~"web|api"}')

    const clientErrorLogs = targets.find((target: { expr?: string }) => target.expr?.includes('analytics.error.client'))

    // the same goes for errors in the browser
    expect(clientErrorLogs.expr).toContain('{service_name=~"web|api"}')

    const missRate = dashboard.panels
      .flatMap((panel: { targets?: Array<{ expr?: string }> }) => panel.targets ?? [])
      .map((target: { expr?: string }) => target.expr ?? '')
      .find((expr: string) => expr.includes(String.raw`outcome=\"miss\"`) || expr.includes('outcome="miss"'))

    expect(missRate).toContain('outcome=~"hit|miss"')
  })

  test('loki keeps logs for 30 days', async () => {
    const config = await Bun.file('infra/observability/loki/loki.yml').text()

    expect(config).toContain('retention_period: 720h')
    expect(config).toContain('max_query_lookback: 720h')
  })

  test('contains no persisted webhook, credentials, or high-cardinality Loki labels', () => {
    const files = [
      read('compose.yml'),
      read('alertmanager', 'alertmanager.yml'),
      read('alert-relay', 'main.ts'),
      read('alert-relay', 'discord.ts'),
      read('otel-collector', 'config.yml'),
      read('loki', 'loki.yml'),
      read('prometheus', 'prometheus.yml'),
    ].join('\n')

    expect(files).not.toMatch(/discord(?:app)?\.com\/api\/webhooks/i)
    expect(files).not.toMatch(/(?:password|token|secret):\s*[A-Za-z0-9_-]{16,}/i)
    expect(files).not.toMatch(/(?:request|trace|span|job|operation|user|guild)[_.-]?id.*(?:label|index)/i)
  })
})

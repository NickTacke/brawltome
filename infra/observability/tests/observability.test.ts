import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse } from 'yaml'
import { verifyRenderedTopology } from '../verify-rendered-topology'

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
  'ReplayArtQueueBackedUp',
  'ReplayArtJobFailed',
  'ScheduleMaterializationLate',
  'WorkerPlannerFailing',
  'NewDeadLetters',
  'RankedCoverageDeadLettersElevated',
  'RefreshFailuresElevated',
  'BrawlhallaSourceUnavailable',
  'HttpLatencyHigh',
  'HttpErrorRateHigh',
  'PostgresWalArchiveFailing',
  'PostgresBackupStale',
  'PostgresRestoreTestFailed',
  'TelemetryStorageNearQuota',
  'PostgresDiskSpaceLow',
  'FilesystemSpaceCritical',
] as const

function dashboard(name: string) {
  return JSON.parse(read('grafana', 'dashboards', `${name}.json`)) as {
    panels: Array<{ title: string; targets?: Array<{ expr?: string }> }>
  }
}

describe('observability deployment contract', () => {
  // the wrapper's own tests stop at the topology check, so nothing else parses the lines after it
  test('the deploy wrapper parses to its last line', () => {
    expect(Bun.spawnSync(['bash', '-n', deploy('deploy-via-dokploy.sh')]).exitCode).toBe(0)
  })

  test('renders the approved topology with resource limits and 30 days of metrics', async () => {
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
        DISCORD_WEBHOOK_URL_FILE: '/var/lib/brawltome-observability-secrets/discord-webhook-url',
        HEALTHCHECKS_PING_URL_FILE: '/var/lib/brawltome-observability-secrets/healthchecks-ping-url',
        METRICS_SCRAPE_SECRET_FILE: '/var/lib/brawltome-observability-secrets/metrics-scrape-secret',
        OTEL_INGEST_TOKEN_FILE: '/var/lib/brawltome-observability-secrets/otel-ingest-token',
        GRAFANA_ADMIN_PASSWORD_FILE: '/var/lib/brawltome-observability-secrets/grafana-admin-password',
      },
      stdout: 'pipe',
      stderr: 'pipe',
    })

    expect(compose.exitCode, compose.stderr.toString()).toBe(0)

    const rendered = JSON.parse(compose.stdout.toString()) as {
      services: Record<
        string,
        {
          command?: string[]
          deploy?: { resources?: { limits?: { cpus?: number; memory?: string; pids?: number } } }
          security_opt?: string[]
        }
      >
    }

    // Dokploy adds Grafana's routing labels at deploy time, so compose.yml alone lacks only those
    expect(verifyRenderedTopology(rendered)).toEqual(['Grafana labels must be a string map'])

    for (const [name, service] of Object.entries(rendered.services)) {
      expect(service.deploy?.resources?.limits?.cpus, `${name} CPU limit`).toBeGreaterThan(0)
      expect(service.deploy?.resources?.limits?.memory, `${name} memory limit`).toBeTruthy()
      expect(service.deploy?.resources?.limits?.pids, `${name} PID limit`).toBeGreaterThan(0)
      expect(service.security_opt, `${name} no-new-privileges`).toContain('no-new-privileges:true')
    }

    expect(rendered.services.prometheus?.command).toEqual(
      expect.arrayContaining(['--storage.tsdb.retention.time=30d', '--storage.tsdb.retention.size=800MB']),
    )
  }, 20_000)

  test('scrapes application metrics and probes dependency readiness', () => {
    const config = parse(read('prometheus', 'prometheus.yml')) as {
      rule_files: string[]
      scrape_configs: Array<{
        job_name: string
        static_configs: Array<{
          targets: string[]
          labels?: Record<string, string>
        }>
      }>
    }

    // promtool passes without the alerts, so only this notices that Prometheus stopped loading them
    expect(config.rule_files).toContain('/etc/prometheus/rules/alerts.yml')

    const job = (name: string) => config.scrape_configs.find(({ job_name }) => job_name === name)?.static_configs

    expect(job('api')).toEqual([{ targets: ['api:3000'], labels: { runtime: 'api' } }])

    expect(job('operations-worker')).toEqual([
      {
        targets: ['operations-worker:3001'],
        labels: { runtime: 'operations-worker' },
      },
    ])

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

    expect(rules).toContain('refresh_failures_total{failure_category!~"admission_deferred|source_unavailable"}')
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

  // the privacy page promises that measurement data, which is kept as logs, is deleted after 30 days
  test('loki deletes logs after 30 days', () => {
    const config = parse(read('loki', 'loki.yml')) as {
      compactor: { retention_enabled: boolean }
      limits_config: { retention_period: string }
    }

    expect(config.compactor.retention_enabled).toBe(true)
    expect(config.limits_config.retention_period).toBe('720h')
  })

  test('tempo deletes traces after 7 days', () => {
    const config = parse(read('tempo', 'tempo.yml')) as { compactor: { compaction: { block_retention: string } } }

    expect(config.compactor.compaction.block_retention).toBe('168h')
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

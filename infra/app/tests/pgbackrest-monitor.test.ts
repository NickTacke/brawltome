import { afterEach, describe, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const backups = resolve(import.meta.dir, '../backups')
const monitor = join(backups, 'pgbackrest-monitor.sh')
const temporaryDirectories: string[] = []
const hour = 3600

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true })
  }
})

type Backup = { type: 'full' | 'diff' | 'incr'; stop: number; size: number; repositorySize: number }

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

// the shape of `pgbackrest info --output=json` for one stanza, trimmed to the fields pgBackRest always writes
function info(backupList: Backup[], newestWal = '000000010000000000000001'): string {
  return JSON.stringify([
    {
      archive: [{ database: { id: 1, 'repo-key': 1 }, id: '16-1', max: newestWal, min: '000000010000000000000001' }],
      backup: backupList.map((backup) => ({
        info: {
          delta: backup.size,
          repository: { delta: backup.repositorySize, size: backup.repositorySize },
          size: backup.size,
        },
        label: `fixture-${backup.stop}`,
        timestamp: { start: backup.stop - 600, stop: backup.stop },
        type: backup.type,
      })),
      name: 'brawltome',
      status: { code: 0, message: 'ok' },
    },
  ])
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'brawltome-pgbackrest-monitor-'))

  temporaryDirectories.push(root)
  const bin = join(root, 'bin')
  const metrics = join(root, 'metrics', 'pgbackrest.prom')

  mkdirSync(bin)
  mkdirSync(join(root, 'metrics'))

  writeFileSync(
    join(bin, 'docker'),
    `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$FAKE_DIR/calls.log"
case "$1" in
  ps)
    if [[ $FAKE_POSTGRES_RUNNING == 1 ]]; then printf '%s\\n' postgres-container; fi
    # docker run on the postgres image copies its project and service labels, but not the one compose sets
    if [[ $FAKE_COPY_RUNNING == 1 && $* != *'label=com.docker.compose.oneoff=False'* ]]; then
      printf '%s\\n' restored-copy
    fi
    ;;
  exec)
    [[ $2 == postgres-container ]] || exit 1
    case "$*" in
      *' check') exit "$FAKE_CHECK_STATUS" ;;
      *' --output=json info') cat "$FAKE_DIR/info.json"; exit "$FAKE_INFO_STATUS" ;;
      *) exit 64 ;;
    esac
    ;;
  *) exit 64 ;;
esac
`,
  )

  chmodSync(join(bin, 'docker'), 0o755)

  const env = {
    ...process.env,
    COMPOSE_PROJECT: 'fixture-project',
    FAKE_CHECK_STATUS: '0',
    FAKE_COPY_RUNNING: '0',
    FAKE_DIR: root,
    FAKE_INFO_STATUS: '0',
    FAKE_POSTGRES_RUNNING: '1',
    PATH: `${bin}:${process.env.PATH}`,
    PGBACKREST_EXEC: join(backups, 'pgbackrest-exec.sh'),
    PGBACKREST_METRICS_FILE: metrics,
  }

  return {
    env,
    metrics,
    calls: () => (existsSync(join(root, 'calls.log')) ? readFileSync(join(root, 'calls.log'), 'utf8') : ''),
    repository: (backupList: Backup[], newestWal?: string) =>
      writeFileSync(join(root, 'info.json'), info(backupList, newestWal)),
  }
}

function run(env: Record<string, string | undefined>) {
  return Bun.spawnSync(['bash', monitor], { env, stderr: 'pipe', stdout: 'pipe' })
}

function metric(file: string, name: string): number {
  const match = readFileSync(file, 'utf8').match(new RegExp(`^${name} (\\d+)$`, 'm'))

  if (!match) {
    throw new Error(`${name} is missing from ${file}`)
  }

  return Number(match[1])
}

describe('pgBackRest monitor', () => {
  test('publishes a passing check and the newest full backup', () => {
    const { env, metrics, calls, repository } = fixture()
    const newestFull = nowSeconds() - 2 * hour

    repository(
      [
        { type: 'full', stop: nowSeconds() - 26 * hour, size: 1_000, repositorySize: 100 },
        { type: 'full', stop: newestFull, size: 29_000_000_000, repositorySize: 8_000_000_000 },
        { type: 'diff', stop: nowSeconds() - hour, size: 5_000, repositorySize: 500 },
      ],
      '0000000100000002000000A3',
    )

    const before = nowSeconds()

    const result = run(env)

    expect(result.exitCode, result.stderr.toString()).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_check_ok')).toBe(1)
    expect(metric(metrics, 'brawltome_pgbackrest_check_last_success_timestamp_seconds')).toBeGreaterThanOrEqual(before)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds')).toBe(newestFull)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_database_bytes')).toBe(29_000_000_000)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_repository_bytes')).toBe(8_000_000_000)
    // log 2, segment 0xA3, 256 segments of 16 MiB to a log
    expect(metric(metrics, 'brawltome_pgbackrest_archive_max_wal_segment')).toBe(2 * 256 + 0xa3)
    expect(calls()).toContain('label=com.docker.compose.project=fixture-project')
    expect(calls()).toContain('exec postgres-container pgbackrest --stanza=brawltome check')
  })

  test('keeps the time of the last passing check when the check fails', () => {
    const { env, metrics, repository } = fixture()

    repository([{ type: 'full', stop: nowSeconds() - hour, size: 1_000, repositorySize: 100 }])
    expect(run(env).exitCode).toBe(0)
    const lastPass = metric(metrics, 'brawltome_pgbackrest_check_last_success_timestamp_seconds')

    const failed = run({ ...env, FAKE_CHECK_STATUS: '1' })

    expect(failed.exitCode).not.toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_check_ok')).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_check_last_success_timestamp_seconds')).toBe(lastPass)
  })

  test('keeps a stale backup time when the repository cannot be read', () => {
    const { env, metrics, repository } = fixture()
    const staleBackup = nowSeconds() - 31 * hour

    repository([{ type: 'full', stop: staleBackup, size: 1_000, repositorySize: 100 }])
    expect(run(env).exitCode).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds')).toBe(staleBackup)

    const unreadable = run({ ...env, FAKE_CHECK_STATUS: '1', FAKE_INFO_STATUS: '1' })

    expect(unreadable.exitCode).not.toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds')).toBe(staleBackup)
  })

  test('reports no backup before the first full backup', () => {
    const { env, metrics, repository } = fixture()

    repository([])

    expect(run(env).exitCode).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_full_backup_last_stop_timestamp_seconds')).toBe(0)
  })

  test('checks production while a restored copy runs on the same image', () => {
    const { env, metrics, calls, repository } = fixture()

    repository([{ type: 'full', stop: nowSeconds() - hour, size: 1_000, repositorySize: 100 }])

    const result = run({ ...env, FAKE_COPY_RUNNING: '1' })

    expect(result.exitCode, result.stderr.toString()).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_check_ok')).toBe(1)
    expect(calls()).toContain('exec postgres-container pgbackrest --stanza=brawltome check')
  })

  test('fails without running pgbackrest when PostgreSQL is not running', () => {
    const { env, metrics, calls, repository } = fixture()

    repository([{ type: 'full', stop: nowSeconds() - hour, size: 1_000, repositorySize: 100 }])

    const result = run({ ...env, FAKE_POSTGRES_RUNNING: '0' })

    expect(result.exitCode).not.toBe(0)
    expect(result.stderr.toString()).toContain('expected one running postgres container')
    expect(metric(metrics, 'brawltome_pgbackrest_check_ok')).toBe(0)
    expect(metric(metrics, 'brawltome_pgbackrest_check_last_success_timestamp_seconds')).toBe(0)
    expect(calls()).not.toContain('exec')
  })
})

import { afterEach, describe, expect, test } from 'bun:test'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const restoreTest = resolve(import.meta.dir, '../backups/pgbackrest-restore-test.sh')
const temporaryDirectories: string[] = []
const restoredTo = 1_797_000_000

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true })
  }
})

// stand-in for the docker CLI: one production postgres container, the restore run, and the copy it starts. The copy
// answers the script's queries from FAKE_* variables.
const dockerStub = `#!/usr/bin/env bash
printf '%s\\n' "$*" >>"$FAKE_DIR/calls.log"
case "$1" in
  ps)
    printf '%s\\n' production-postgres
    # docker run on the postgres image copies its project and service labels, but not the one compose sets
    if [[ $FAKE_OTHER_COPY_RUNNING == 1 && $* != *'label=com.docker.compose.oneoff=False'* ]]; then
      printf '%s\\n' other-copy
    fi
    ;;
  inspect)
    case "\${@: -1}" in
      production-postgres) printf '%s\\n' sha256:fixture-image ;;
      brawltome-restore-test)
        if [[ -e $FAKE_DIR/copy-running && $FAKE_COPY_STOPS != 1 ]]; then echo true; else echo false; fi
        ;;
      *) exit 1 ;;
    esac
    ;;
  run)
    if [[ " $* " == *' --detach '* ]]; then
      touch "$FAKE_DIR/copy-running"
      exit 0
    fi
    # pgBackRest refuses to restore into a directory that holds files
    if [[ -n $(ls -A "$FAKE_SCRATCH/data") ]]; then
      echo 'ERROR: [040]: unable to restore to path because it contains files' >&2
      exit 40
    fi
    touch "$FAKE_SCRATCH/data/restored"
    exit "$FAKE_RESTORE_STATUS"
    ;;
  exec)
    container=$2
    shift 2
    if [[ $container == production-postgres ]]; then
      printf '%s\\n' "$FAKE_PRODUCTION_ROWS"
      exit 0
    fi
    [[ $FAKE_COPY_STOPS != 1 && -e $FAKE_DIR/copy-running ]] || exit 2
    case "$*" in
      pg_dump*) exit "$FAKE_DUMP_STATUS" ;;
      *'select 1') echo 1 ;;
      *'show archive_mode') printf '%s\\n' "$FAKE_ARCHIVE_MODE" ;;
      *coalesce*) printf '%s\\n' "$FAKE_LAG" ;;
      *pg_is_in_recovery*) echo t ;;
      *'pg_wal_replay_pause()') echo ;;
      *pg_get_wal_replay_pause_state*) echo paused ;;
      *'extract(epoch from pg_last_xact_replay_timestamp())::bigint') printf '%s\\n' "$FAKE_REPLAYED_TO" ;;
      *'count(*)'*) printf '%s\\n' "$FAKE_RESTORED_ROWS" ;;
      *) exit 64 ;;
    esac
    ;;
  rm)
    rm -f "$FAKE_DIR/copy-running"
    ;;
  logs)
    echo 'fixture copy log line'
    ;;
  *) exit 64 ;;
esac
`

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'brawltome-restore-test-'))

  temporaryDirectories.push(root)

  const bin = join(root, 'bin')
  const scratch = join(root, 'scratch')
  const metrics = join(root, 'metrics', 'restore-test.prom')
  const secrets = join(root, 'pgbackrest-restore-test.conf')

  for (const directory of [bin, scratch, join(root, 'metrics')]) {
    mkdirSync(directory)
  }

  writeFileSync(secrets, '[global]\nrepo1-s3-key=fixture\n')

  for (const [command, body] of [
    ['docker', dockerStub],
    ['flock', '#!/bin/sh\nexit "$FAKE_LOCK_STATUS"\n'],
    // the data directory belongs to the container's postgres user, which the test user cannot chown to
    ['chown', '#!/bin/sh\nexit 0\n'],
  ] as const) {
    writeFileSync(join(bin, command), body)
    chmodSync(join(bin, command), 0o755)
  }

  const env = {
    ...process.env,
    COMPOSE_PROJECT: 'fixture-project',
    FAKE_ARCHIVE_MODE: 'off',
    FAKE_COPY_STOPS: '0',
    FAKE_DIR: root,
    FAKE_LOCK_STATUS: '0',
    FAKE_DUMP_STATUS: '0',
    FAKE_LAG: '120',
    FAKE_OTHER_COPY_RUNNING: '0',
    FAKE_PRODUCTION_ROWS: '1000',
    FAKE_REPLAYED_TO: String(restoredTo),
    FAKE_RESTORE_STATUS: '0',
    FAKE_RESTORED_ROWS: '1000',
    FAKE_SCRATCH: scratch,
    PATH: `${bin}:${process.env.PATH}`,
    RESTORE_TEST_LOCK_FILE: join(root, 'restore-test.lock'),
    RESTORE_TEST_METRICS_FILE: metrics,
    RESTORE_TEST_MIN_FREE_BYTES: '0',
    RESTORE_TEST_POLL_SECONDS: '0',
    RESTORE_TEST_SCRATCH_DIR: scratch,
    RESTORE_TEST_SECRETS_FILE: secrets,
  }

  return {
    env,
    metrics,
    scratch,
    secrets,
    calls: () => (existsSync(join(root, 'calls.log')) ? readFileSync(join(root, 'calls.log'), 'utf8').split('\n') : []),
  }
}

function run(env: Record<string, string | undefined>) {
  return Bun.spawnSync(['bash', restoreTest], { env, stderr: 'pipe', stdout: 'pipe' })
}

function metric(file: string, name: string): number {
  const match = readFileSync(file, 'utf8').match(
    new RegExp(`^${name.replaceAll(/[{}]/g, String.raw`\$&`)} (\\d+)$`, 'm'),
  )

  if (!match) {
    throw new Error(`${name} is missing from ${file}`)
  }

  return Number(match[1])
}

const reasons = ['config', 'restore', 'start', 'replay', 'rows', 'dump']

function failureReasons(file: string): string[] {
  return reasons.filter(
    (reason) => metric(file, `brawltome_postgres_restore_test_failure_reason{reason="${reason}"}`) === 1,
  )
}

// a passing run happened before, at these times
function previousPass(metrics: string) {
  writeFileSync(
    metrics,
    'brawltome_postgres_restore_test_last_success_timestamp_seconds 1700000000\n' +
      'brawltome_postgres_restore_test_replayed_to_timestamp_seconds 1699999000\n',
  )
}

function expectNothingLeftBehind(scratch: string, calls: string[]) {
  expect(existsSync(join(scratch, 'data'))).toBe(false)
  expect(calls.at(-2)).toBe('rm -f brawltome-restore-test-restore brawltome-restore-test')
}

describe('weekly restore test', () => {
  test('restores, replays, checks and leaves nothing behind', () => {
    const { env, metrics, scratch, secrets, calls } = fixture()
    const before = Math.floor(Date.now() / 1000)

    const result = run(env)

    expect(result.exitCode, result.stderr.toString() + result.stdout.toString()).toBe(0)
    expect(metric(metrics, 'brawltome_postgres_restore_test_ok')).toBe(1)

    expect(metric(metrics, 'brawltome_postgres_restore_test_last_success_timestamp_seconds')).toBeGreaterThanOrEqual(
      before,
    )

    expect(metric(metrics, 'brawltome_postgres_restore_test_replayed_to_timestamp_seconds')).toBe(restoredTo)
    expect(failureReasons(metrics)).toEqual([])

    const restore = calls().find((call) => call.startsWith('run --rm'))
    const copy = calls().find((call) => call.startsWith('run --detach'))

    expect(restore).toContain('sha256:fixture-image')
    expect(restore).toContain('pgbackrest --stanza=brawltome --type=standby --archive-mode=off restore')
    expect(restore).toContain(`--volume ${secrets}:/etc/pgbackrest/conf.d/repo-secrets.conf:ro`)
    expect(restore).toContain('--network bridge')
    expect(copy).toContain('postgres -c archive_mode=off')
    expect(calls().some((call) => call.includes('pg_promote'))).toBe(false)
    expect(calls().some((call) => call.includes('pg_dump') && call.includes('--format=custom'))).toBe(true)
    expectNothingLeftBehind(scratch, calls())
  })

  test('finds production while another copy runs on the same image', () => {
    const { env, metrics } = fixture()

    const result = run({ ...env, FAKE_OTHER_COPY_RUNNING: '1' })

    expect(result.exitCode, result.stderr.toString() + result.stdout.toString()).toBe(0)
    expect(metric(metrics, 'brawltome_postgres_restore_test_ok')).toBe(1)
  })

  test('cleans up and keeps the last pass when the restore fails', () => {
    const { env, metrics, scratch, calls } = fixture()

    previousPass(metrics)

    const result = run({ ...env, FAKE_RESTORE_STATUS: '1' })

    expect(result.exitCode).not.toBe(0)
    expect(metric(metrics, 'brawltome_postgres_restore_test_ok')).toBe(0)
    expect(metric(metrics, 'brawltome_postgres_restore_test_last_success_timestamp_seconds')).toBe(1_700_000_000)
    expect(metric(metrics, 'brawltome_postgres_restore_test_replayed_to_timestamp_seconds')).toBe(1_699_999_000)
    expect(failureReasons(metrics)).toEqual(['restore'])
    expect(calls().some((call) => call.startsWith('run --detach'))).toBe(false)
    expectNothingLeftBehind(scratch, calls())
  })

  test('fails when replay does not catch up before the deadline', () => {
    const { env, metrics, scratch, calls } = fixture()

    const result = run({ ...env, FAKE_LAG: '86400', RESTORE_TEST_REPLAY_TIMEOUT_SECONDS: '1' })

    expect(result.exitCode).not.toBe(0)
    expect(result.stdout.toString()).toContain('did not catch up')
    expect(failureReasons(metrics)).toEqual(['replay'])
    expect(result.stderr.toString()).toContain('[copy] fixture copy log line')
    expectNothingLeftBehind(scratch, calls())
  })

  test('fails when the copy stops before it accepts connections', () => {
    const { env, metrics, scratch, calls } = fixture()

    const result = run({ ...env, FAKE_COPY_STOPS: '1' })

    expect(result.exitCode).not.toBe(0)
    expect(result.stdout.toString()).toContain('the restored copy stopped')
    expect(failureReasons(metrics)).toEqual(['start'])
    expectNothingLeftBehind(scratch, calls())
  })

  test('refuses a copy that would archive WAL', () => {
    const { env, metrics, calls } = fixture()

    const result = run({ ...env, FAKE_ARCHIVE_MODE: 'on' })

    expect(result.exitCode).not.toBe(0)
    expect(failureReasons(metrics)).toEqual(['start'])
    expect(calls().some((call) => call.includes('pg_dump'))).toBe(false)
  })

  test.each([
    ['an empty table', '0', '0'],
    ['a table with far fewer rows than production', '700', '1000'],
  ])('fails on %s', (_case, restoredRows, productionRows) => {
    const { env, metrics, scratch, calls } = fixture()

    const result = run({ ...env, FAKE_RESTORED_ROWS: restoredRows, FAKE_PRODUCTION_ROWS: productionRows })

    expect(result.exitCode).not.toBe(0)
    expect(failureReasons(metrics)).toEqual(['rows'])
    expectNothingLeftBehind(scratch, calls())
  })

  test('fails when pg_dump cannot read every row', () => {
    const { env, metrics, scratch, calls } = fixture()

    const result = run({ ...env, FAKE_DUMP_STATUS: '1' })

    expect(result.exitCode).not.toBe(0)
    expect(failureReasons(metrics)).toEqual(['dump'])
    expectNothingLeftBehind(scratch, calls())
  })

  test('removes what a run that died left behind before restoring', () => {
    const { env, metrics, scratch } = fixture()

    mkdirSync(join(scratch, 'data', 'pgdata'), { recursive: true })
    writeFileSync(join(scratch, 'data', 'pgdata', 'PG_VERSION'), '16\n')

    const result = run(env)

    expect(result.exitCode, result.stderr.toString()).toBe(0)
    expect(metric(metrics, 'brawltome_postgres_restore_test_ok')).toBe(1)
  })

  test('leaves a restore test that is already running alone', () => {
    const { env, metrics, calls } = fixture()

    const result = run({ ...env, FAKE_LOCK_STATUS: '1' })

    expect(result.exitCode).toBe(0)
    expect(existsSync(metrics)).toBe(false)
    expect(calls().filter((call) => call.startsWith('rm') || call.startsWith('run'))).toEqual([])
  })
})

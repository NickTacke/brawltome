#!/usr/bin/env bash
# Weekly restore test. Restores the latest full backup from R2 into a throwaway container, replays WAL until the copy
# is within 15 minutes of production, checks that core tables hold about as many rows as production, and reads every
# row with pg_dump. The result goes to node-exporter's textfile directory for the PostgresRestoreTestFailed alert.
#
# The copy cannot write to the repository: it gets a read-only R2 key, runs with archive_mode=off, and stays a standby
# that is never promoted.
set -euo pipefail

COMPOSE_PROJECT=${COMPOSE_PROJECT:-compose-program-virtual-microchip-uqxbrw}
RESTORE_TEST_SECRETS_FILE=${RESTORE_TEST_SECRETS_FILE:-/var/lib/brawltome-secrets/pgbackrest-restore-test.conf}
# on the host disk, not the PostgreSQL data filesystem
RESTORE_TEST_SCRATCH_DIR=${RESTORE_TEST_SCRATCH_DIR:-/var/lib/brawltome-restore-test}
RESTORE_TEST_METRICS_FILE=${RESTORE_TEST_METRICS_FILE:-/srv/brawltome-observability/backup-integrity/brawltome-restore-test.prom}
RESTORE_TEST_LOCK_FILE=${RESTORE_TEST_LOCK_FILE:-/run/brawltome-pgbackrest-restore-test/restore-test.lock}
# the restored database plus WAL waiting for replay; the database was 29 GB on 2026-12-20
RESTORE_TEST_MIN_FREE_BYTES=${RESTORE_TEST_MIN_FREE_BYTES:-68719476736}
RESTORE_TEST_MAX_LAG_SECONDS=${RESTORE_TEST_MAX_LAG_SECONDS:-900}
RESTORE_TEST_REPLAY_TIMEOUT_SECONDS=${RESTORE_TEST_REPLAY_TIMEOUT_SECONDS:-14400}
RESTORE_TEST_POLL_SECONDS=${RESTORE_TEST_POLL_SECONDS:-30}
RESTORE_TEST_TABLES=${RESTORE_TEST_TABLES:-players.ranked_profiles clans.clans accounts.users}
# the copy needs R2 and must stay off the application network
RESTORE_TEST_NETWORK=${RESTORE_TEST_NETWORK:-bridge}

restore_container=brawltome-restore-test-restore
copy_container=brawltome-restore-test
data_dir=$RESTORE_TEST_SCRATCH_DIR/data
metrics_dir=${RESTORE_TEST_METRICS_FILE%/*}
started=$(date -u +%s)
holds_lock=0
copy_started=0
# fixed failure reasons published as metric labels; update failure_reason before each step that can fail
failure_reasons=(config restore start replay rows dump)
failure_reason=config

log() {
  printf '[restore-test] %s\n' "$*"
}

# <metric>: prints the value the previous run published, or 0
previous() {
  if [[ ! -r $RESTORE_TEST_METRICS_FILE ]]; then
    printf '0\n'
    return
  fi

  awk -v name="$1" '$1 == name { value = $2 } END { print (value ~ /^[0-9]+$/ ? value : 0) }' "$RESTORE_TEST_METRICS_FILE"
}

last_success=$(previous brawltome_postgres_restore_test_last_success_timestamp_seconds)
replayed_to=$(previous brawltome_postgres_restore_test_replayed_to_timestamp_seconds)

write_metrics() {
  local ok=$1 now temporary reason value

  now=$(date -u +%s)
  temporary=$(mktemp "$metrics_dir/.restore-test.XXXXXX")
  chmod 0644 "$temporary"
  cat >"$temporary" <<METRICS
# HELP brawltome_postgres_restore_test_ok Whether the latest restore test passed.
# TYPE brawltome_postgres_restore_test_ok gauge
brawltome_postgres_restore_test_ok $ok
# HELP brawltome_postgres_restore_test_last_run_timestamp_seconds Unix time the latest restore test ended.
# TYPE brawltome_postgres_restore_test_last_run_timestamp_seconds gauge
brawltome_postgres_restore_test_last_run_timestamp_seconds $now
# HELP brawltome_postgres_restore_test_last_success_timestamp_seconds Unix time the latest passing restore test ended.
# TYPE brawltome_postgres_restore_test_last_success_timestamp_seconds gauge
brawltome_postgres_restore_test_last_success_timestamp_seconds $last_success
# HELP brawltome_postgres_restore_test_replayed_to_timestamp_seconds Commit time of the last transaction the latest passing restore test replayed.
# TYPE brawltome_postgres_restore_test_replayed_to_timestamp_seconds gauge
brawltome_postgres_restore_test_replayed_to_timestamp_seconds $replayed_to
# HELP brawltome_postgres_restore_test_duration_seconds How long the latest restore test ran.
# TYPE brawltome_postgres_restore_test_duration_seconds gauge
brawltome_postgres_restore_test_duration_seconds $((now - started))
# HELP brawltome_postgres_restore_test_failure_reason Why the latest restore test failed (1 for the active reason).
# TYPE brawltome_postgres_restore_test_failure_reason gauge
METRICS
  for reason in "${failure_reasons[@]}"; do
    value=0
    [[ $ok == 0 && $reason == "$failure_reason" ]] && value=1
    printf 'brawltome_postgres_restore_test_failure_reason{reason="%s"} %s\n' "$reason" "$value" >>"$temporary"
  done
  mv "$temporary" "$RESTORE_TEST_METRICS_FILE"
}

remove_copy() {
  docker rm -f "$restore_container" "$copy_container" >/dev/null 2>&1 || true
  rm -rf "$data_dir"
}

on_exit() {
  local status=$1

  trap - EXIT

  if (( holds_lock == 1 )); then
    if (( status != 0 && copy_started == 1 )); then
      docker logs --tail 30 "$copy_container" 2>&1 | sed 's/^/[copy] /' >&2 || true
    fi

    remove_copy
  fi

  if (( status != 0 )); then
    write_metrics 0
  fi

  exit "$status"
}
trap 'on_exit $?' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# a copy started with docker run inherits the project and service labels from the image; compose itself sets oneoff
running_postgres_container() {
  docker ps -q --filter status=running \
    --filter "label=com.docker.compose.project=$COMPOSE_PROJECT" \
    --filter label=com.docker.compose.service=postgres \
    --filter label=com.docker.compose.oneoff=False
}

copy_sql() {
  docker exec "$copy_container" psql -XAtq -v ON_ERROR_STOP=1 -U brawltome_owner -d brawltome -c "$1"
}

production_sql() {
  docker exec "$production" psql -XAtq -v ON_ERROR_STOP=1 -U brawltome_owner -d brawltome -c "$1"
}

# fails the run when the copy stopped or the replay deadline passed
ensure_copy_progressing() {
  if [[ $(docker inspect -f '{{.State.Running}}' "$copy_container" 2>/dev/null) != true ]]; then
    log 'the restored copy stopped'
    exit 1
  fi

  if (( $(date -u +%s) >= replay_deadline )); then
    log "the restored copy did not catch up within ${RESTORE_TEST_REPLAY_TIMEOUT_SECONDS}s"
    exit 1
  fi
}

# prints how many seconds the copy is behind production, or -1 before it replayed a transaction
replay_lag() {
  local lag

  lag=$(copy_sql 'select coalesce(extract(epoch from now() - pg_last_xact_replay_timestamp())::bigint, -1)' 2>/dev/null) ||
    lag=-1
  [[ $lag =~ ^-?[0-9]+$ ]] || lag=-1
  printf '%s\n' "$lag"
}

for setting in RESTORE_TEST_MIN_FREE_BYTES RESTORE_TEST_MAX_LAG_SECONDS RESTORE_TEST_REPLAY_TIMEOUT_SECONDS \
  RESTORE_TEST_POLL_SECONDS; do
  [[ ${!setting} =~ ^[0-9]+$ ]] || {
    log "$setting must be a non-negative integer"
    exit 1
  }
done

for table in $RESTORE_TEST_TABLES; do
  [[ $table =~ ^[a-z_]+\.[a-z_]+$ ]] || {
    log "RESTORE_TEST_TABLES holds an invalid table name: $table"
    exit 1
  }
done

[[ -d $metrics_dir && -w $metrics_dir ]] || {
  log "metrics directory $metrics_dir is not writable"
  exit 1
}

[[ -r $RESTORE_TEST_SECRETS_FILE ]] || {
  log "$RESTORE_TEST_SECRETS_FILE is unreadable"
  exit 1
}

exec 9>"$RESTORE_TEST_LOCK_FILE"
if ! flock -n 9; then
  log 'a restore test is already running'
  exit 0
fi

holds_lock=1

production=$(running_postgres_container)
[[ -n $production && $production != *$'\n'* ]] || {
  log "expected one running postgres container in compose project $COMPOSE_PROJECT"
  exit 1
}

# the image production runs, so the copy has the same PostgreSQL and pgBackRest
image=$(docker inspect -f '{{.Image}}' "$production")

# a run that died, for example in a reboot, leaves its containers and data behind
remove_copy

free_bytes=$(python3 -c 'import shutil, sys; print(shutil.disk_usage(sys.argv[1]).free)' "$RESTORE_TEST_SCRATCH_DIR")
(( free_bytes >= RESTORE_TEST_MIN_FREE_BYTES )) || {
  log "$RESTORE_TEST_SCRATCH_DIR has $free_bytes bytes free, the test needs $RESTORE_TEST_MIN_FREE_BYTES"
  exit 1
}

install -d -m 0700 "$data_dir"
chown 70:70 "$data_dir"

copy_options=(
  --user 70:70
  --read-only
  --cap-drop ALL
  --security-opt no-new-privileges:true
  --network "$RESTORE_TEST_NETWORK"
  --cpus 1
  --memory 2g
  --pids-limit 256
  --tmpfs "/tmp:rw,noexec,nosuid,nodev,size=32m"
  --tmpfs "/run/postgresql:rw,noexec,nosuid,nodev,size=16m"
  --env PGDATA=/var/lib/postgresql/data/pgdata
  --volume "$data_dir:/var/lib/postgresql/data"
  --volume "$RESTORE_TEST_SECRETS_FILE:/etc/pgbackrest/conf.d/repo-secrets.conf:ro"
)

failure_reason=restore
log "restoring the latest full backup with image $image"
docker run --rm --name "$restore_container" "${copy_options[@]}" "$image" \
  pgbackrest --stanza=brawltome --type=standby --archive-mode=off restore

failure_reason=start
replay_deadline=$(($(date -u +%s) + RESTORE_TEST_REPLAY_TIMEOUT_SECONDS))
copy_started=1
docker run --detach --name "$copy_container" --shm-size 256m "${copy_options[@]}" "$image" \
  postgres -c archive_mode=off -c hot_standby=on >/dev/null
until copy_sql 'select 1' >/dev/null 2>&1; do
  ensure_copy_progressing
  sleep "$RESTORE_TEST_POLL_SECONDS"
done

[[ $(copy_sql 'show archive_mode') == off ]] || {
  log 'the restored copy would archive WAL'
  exit 1
}

failure_reason=replay
log 'replaying WAL from R2'
until lag=$(replay_lag) && (( lag >= 0 && lag <= RESTORE_TEST_MAX_LAG_SECONDS )); do
  ensure_copy_progressing
  sleep "$RESTORE_TEST_POLL_SECONDS"
done

[[ $(copy_sql 'select pg_is_in_recovery()') == t ]] || {
  log 'the restored copy left recovery'
  exit 1
}

# replay would cancel the long pg_dump transaction below, so it stops here
copy_sql 'select pg_wal_replay_pause()' >/dev/null
until [[ $(copy_sql 'select pg_get_wal_replay_pause_state()') == paused ]]; do
  ensure_copy_progressing
  sleep 1
done

restored_to=$(copy_sql 'select extract(epoch from pg_last_xact_replay_timestamp())::bigint')
log "replayed up to $lag seconds behind production"

failure_reason=rows
for table in $RESTORE_TEST_TABLES; do
  restored_rows=$(copy_sql "select count(*) from $table")
  # the planner's estimate is free to read and close enough to judge the restored count
  production_rows=$(production_sql "select reltuples::bigint from pg_class where oid = '$table'::regclass")
  log "$table: $restored_rows rows restored, production has about $production_rows"

  (( restored_rows > 0 )) || {
    log "$table is empty in the restored copy"
    exit 1
  }

  if (( production_rows > 0 && restored_rows * 10 < production_rows * 8 )); then
    log "$table has fewer than 80 percent of production's rows in the restored copy"
    exit 1
  fi
done

failure_reason=dump
log 'reading every row with pg_dump'
docker exec "$copy_container" pg_dump -U brawltome_owner -d brawltome --format=custom --compress=0 --no-sync --file=/dev/null

last_success=$(date -u +%s)
replayed_to=$restored_to
write_metrics 1
log "passed in $((last_success - started))s"

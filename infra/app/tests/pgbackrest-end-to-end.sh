#!/usr/bin/env bash
# Proves the pgBackRest setup on a local Docker: builds the postgres image and runs it from the production compose file
# against a local S3 server that answers on the R2 endpoint's name, creates the stanza, archives WAL, takes a full
# backup, then runs the monitor and the restore test from a container with the host's tools and prints their metrics.
# Slow and needs the network, so CI does not run it:
#   bash infra/app/tests/pgbackrest-end-to-end.sh
set -euo pipefail

root=$(CDPATH='' cd -- "$(dirname -- "$0")/../../.." && pwd)
project=brawltome-pgbackrest-e2e
network=$project
# on the Docker host, which is a VM with Docker Desktop or colima
work=/tmp/$project
endpoint=$(awk -F= '$1 == "repo1-s3-endpoint" { print $2 }' "$root/infra/app/postgres/pgbackrest.conf")
alpine=alpine:3.21@sha256:bc21487101ae47172509130ee1092cc273a831968d64b617776d1f69c81e42ab
s3_server=versity/versitygw:v1.12.0@sha256:6c597c8e9f7aa4ea25ebc1c414349949d1b385a08eac84705e1ec2a876bb8158
# the CLI image deploy.sh runs in, plus the host tools the scripts use
runner_image=$project-runner
override=$(mktemp)

log() {
  printf '\n[e2e] %s\n' "$*"
}

compose() {
  BRAWLTOME_IMAGE_TAG=0000000000000000000000000000000000000000 DISCORD_CLIENT_ID=123456789012345678 \
    POSTGRES_DATA_ROOT=$work/pgdata \
    docker compose -p "$project" -f "$root/infra/app/compose.yml" -f "$override" "$@"
}

on_docker_host() {
  docker run --rm -v /tmp:/host-tmp "$alpine" sh -c "$1"
}

# runs a host script as root with the Docker socket, as systemd does on the server
runner() {
  docker run --rm \
    -v /var/run/docker.sock:/var/run/docker.sock \
    -v "$work:$work" \
    -v "$root/infra/app/backups:/opt/backups:ro" \
    -e COMPOSE_PROJECT="$project" \
    -e PGBACKREST_EXEC=/opt/backups/pgbackrest-exec.sh \
    -e PGBACKREST_METRICS_FILE="$work/metrics/brawltome-pgbackrest.prom" \
    -e RESTORE_TEST_SECRETS_FILE="$work/secrets/pgbackrest-restore-test.conf" \
    -e RESTORE_TEST_SCRATCH_DIR="$work/restore" \
    -e RESTORE_TEST_METRICS_FILE="$work/metrics/brawltome-restore-test.prom" \
    -e RESTORE_TEST_LOCK_FILE="$work/restore-test.lock" \
    -e RESTORE_TEST_MIN_FREE_BYTES=1073741824 \
    -e RESTORE_TEST_POLL_SECONDS=2 \
    -e RESTORE_TEST_NETWORK="$network" \
    "$runner_image" "$@"
}

production_sql() {
  compose exec -T postgres psql -XAtq -v ON_ERROR_STOP=1 -U brawltome_owner -d brawltome -c "$1"
}

remove_stack() {
  compose down --volumes --timeout 5 >/dev/null 2>&1 || true
  docker rm -f "$project-s3" brawltome-restore-test brawltome-restore-test-restore >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  on_docker_host "rm -rf /host-tmp/$project" || true
}

trap 'remove_stack; rm -f "$override"' EXIT
cat >"$override" <<YAML
networks:
  application:
    name: $network
secrets:
  postgres_owner_password:
    file: $work/secrets/postgres-owner-password
  postgres_runtime_password:
    file: $work/secrets/postgres-runtime-password
  pgbackrest_repo:
    file: $work/secrets/pgbackrest-repo.conf
YAML
remove_stack

log 'preparing secrets, a certificate for the R2 name and the data directories'
# local-only keys; both secret files get the same pair because the local server has no read-only keys
on_docker_host "
  set -eu
  apk add --no-cache openssl >/dev/null
  mkdir -p /host-tmp/$project/secrets /host-tmp/$project/certs /host-tmp/$project/s3/brawltome-pgbackrest \
    /host-tmp/$project/pgdata /host-tmp/$project/restore /host-tmp/$project/metrics
  cd /host-tmp/$project
  openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=$endpoint -addext subjectAltName=DNS:$endpoint \
    -keyout certs/key.pem -out certs/cert.pem 2>/dev/null
  printf '%s\n' e2e-owner-password >secrets/postgres-owner-password
  printf '%s\n' e2e-runtime-password >secrets/postgres-runtime-password
  printf '%s\n' '[global]' repo1-s3-key=e2e-access-key repo1-s3-key-secret=e2e-secret-key \
    repo1-cipher-pass=e2e-cipher-passphrase '# the local S3 server has a self-signed certificate' \
    repo1-storage-verify-tls=n >secrets/pgbackrest-repo.conf
  cp secrets/pgbackrest-repo.conf secrets/pgbackrest-restore-test.conf
  chown 70:70 secrets/* pgdata
  chmod 0400 secrets/*
  chmod 0700 /host-tmp/$project/restore
"

log "starting the local S3 server as $endpoint"
# internal: nothing on this network can reach the real R2, even when the local server is down
docker network create --internal "$network" >/dev/null
docker run -d --name "$project-s3" --network "$network" --network-alias "$endpoint" \
  -v "$work/s3:/data" -v "$work/certs:/certs:ro" "$s3_server" \
  --access e2e-access-key --secret e2e-secret-key --region auto --port :443 \
  --cert /certs/cert.pem --key /certs/key.pem posix /data >/dev/null
docker run --rm --network "$network" "$alpine" sh -c "
  for attempt in \$(seq 30); do wget -q --spider --no-check-certificate https://$endpoint/ 2>&1 | grep -q 403 && exit 0; sleep 1; done
  exit 1
" || {
  docker logs "$project-s3" >&2
  log 'the local S3 server did not come up'
  exit 1
}

log 'building the runner image'
docker build -q -t "$runner_image" - >/dev/null <<'DOCKERFILE'
FROM docker:29-cli@sha256:b1805116a6a86cc591b5d5f60a910a0715cdcc9d18d866ad68b1457ead25c35c
RUN apk add --no-cache bash coreutils python3 util-linux
DOCKERFILE

log 'building and starting postgres from infra/app/compose.yml'
compose up -d --build --wait postgres

production_sql "
  select name || '=' || setting || coalesce(unit, '') from pg_settings
  where name in ('archive_mode', 'archive_command', 'archive_timeout', 'wal_compression', 'checkpoint_timeout',
    'max_wal_size', 'min_wal_size', 'server_version')
  order by name
"

log 'creating the stanza and checking WAL archiving'
runner /opt/backups/pgbackrest-exec.sh stanza-create
runner /opt/backups/pgbackrest-exec.sh check

log 'writing data, then taking a full backup'
production_sql "
  create schema players;
  create schema clans;
  create schema accounts;
  create table players.ranked_profiles (brawlhalla_id bigint primary key, name text not null);
  create table clans.clans (clan_id bigint primary key, name text not null);
  create table accounts.users (id bigint primary key, name text not null);
  insert into players.ranked_profiles select id, md5(id::text) from generate_series(1, 200000) id;
  insert into clans.clans select id, md5(id::text) from generate_series(1, 5000) id;
  insert into accounts.users select id, md5(id::text) from generate_series(1, 50) id;
  analyze;
"
runner /opt/backups/pgbackrest-exec.sh --type=full backup

log 'writing after the backup, so the restore has WAL to replay'
production_sql "
  insert into players.ranked_profiles select id, md5(id::text) from generate_series(200001, 300000) id;
  insert into accounts.users values (51, 'written after the backup');
"
runner /opt/backups/pgbackrest-exec.sh check

log 'running the monitor'
runner bash /opt/backups/pgbackrest-monitor.sh
on_docker_host "cat /host-tmp/$project/metrics/brawltome-pgbackrest.prom" | grep -v '^#'

log 'running the restore test'
runner bash /opt/backups/pgbackrest-restore-test.sh
on_docker_host "cat /host-tmp/$project/metrics/brawltome-restore-test.prom" | grep -v '^#'

leftovers=$(docker ps -aq --filter name=brawltome-restore-test)
[[ -z $leftovers ]] || {
  log "the restore test left containers behind: $leftovers"
  exit 1
}

on_docker_host "test ! -e /host-tmp/$project/restore/data" || {
  log 'the restore test left its data directory behind'
  exit 1
}

log 'passed'

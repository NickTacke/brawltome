#!/bin/sh
# Zero-downtime deploy of the application stack.
#
# Plain `compose up` stops every changed service before it runs the migration and starts the new containers, so the
# site was unreachable for ~40 s per deploy. This pulls the release images and migrates while the old containers keep
# serving, then replaces each public service by starting the new container beside the old one and stopping the old one
# only once the new one is healthy. Traefik routes only to healthy containers; on SIGTERM the old container reports
# draining on its /serving health check while it keeps answering, so Traefik moves traffic before it stops (api:
# serve.ts, site: site-server.ts). The retry middleware replays requests that still race a closing connection.
#
# CI builds the images and pushes them to GHCR tagged with the commit (ghcr.io/nicktacke/brawltome-<service>:<sha>);
# nothing is built here. The tag is the checked-out commit, read from .git because the deploy container has no git
# binary, unless BRAWLTOME_IMAGE_TAG is set. A commit whose images are not pushed yet fails at the pull, before any
# container is touched.
#
# Dokploy rejects shell operators in a custom compose command and prefixes it with `docker`, so the compose's Command
# setting runs this script in a throwaway CLI container (one line; <app> is the Dokploy app name):
#   run --rm -v /var/run/docker.sock:/var/run/docker.sock
#   -v /etc/dokploy/compose/<app>/code:/etc/dokploy/compose/<app>/code -w /etc/dokploy/compose/<app>/code
#   docker:29-cli@sha256:b1805116a6a86cc591b5d5f60a910a0715cdcc9d18d866ad68b1457ead25c35c
#   sh infra/app/deploy.sh <app> infra/app/compose.yml api site
#
# Emergency rollback by hand: never clear the Command setting. Without it Dokploy runs
# `compose up -d --build --remove-orphans`, which builds postgres and could recreate it. Instead, from the checkout on
# the server, name only the app services so postgres is never touched:
#   BRAWLTOME_IMAGE_TAG=<sha> docker compose -p <app> -f infra/app/compose.yml up -d --no-deps api site operations-worker
# <sha> must be a commit whose images CI pushed. This restarts those services instead of rolling them.
#
# Migrations run while the previous release still serves, so they must stay compatible with it: add before use,
# remove only after a release that no longer reads it.
#
# After converging, smoke checks request the new release from inside its own containers. When they fail, the images
# that ran before the deploy (tagged <project>-<service>:previous before the pull) are rolled back in the same
# zero-downtime way and the script exits non-zero so Dokploy marks the deploy failed. The database is never rolled
# back: the compatibility rule above is what makes running the previous images against the migrated schema safe.
# DEPLOY_SMOKE=0 skips the checks; DEPLOY_SMOKE_FORCE_FAILURE=1 fails them on purpose to exercise the rollback.
set -eu

[ "$#" -ge 2 ] || {
  printf '%s\n' 'usage: deploy.sh <project> <compose file> [rolling service...]' >&2
  exit 2
}
project=$1
file=$2
shift 2

health_timeout_seconds=${DEPLOY_HEALTH_TIMEOUT_SECONDS:-240}
# Traefik refreshes its Docker configuration on health events, throttled to every 2 s by default.
routing_settle_seconds=${DEPLOY_ROUTING_SETTLE_SECONDS:-5}
# Smoke checks retry until this budget is spent; after that each remaining check gets a single attempt.
smoke_timeout_seconds=${DEPLOY_SMOKE_TIMEOUT_SECONDS:-60}
smoke_retry_seconds=${DEPLOY_SMOKE_RETRY_SECONDS:-3}
smoke_request_timeout_seconds=${DEPLOY_SMOKE_REQUEST_TIMEOUT_SECONDS:-10}

compose() {
  docker compose --parallel 1 -p "$project" -f "$file" "$@"
}

log() {
  printf '[deploy] %s\n' "$*"
}

# Prints the commit this checkout is on: BRAWLTOME_IMAGE_TAG when set, otherwise .git/HEAD followed through a loose ref
# or packed-refs.
release_commit() {
  if [ -n "${BRAWLTOME_IMAGE_TAG:-}" ]; then
    printf '%s\n' "$BRAWLTOME_IMAGE_TAG"
    return 0
  fi

  release_head=$(cat .git/HEAD) || return 1
  case "$release_head" in
    'ref: '*) release_ref=${release_head#ref: } ;;
    *)
      printf '%s\n' "$release_head"
      return 0
      ;;
  esac

  if [ -f ".git/$release_ref" ]; then
    cat ".git/$release_ref"
    return 0
  fi

  awk -v ref="$release_ref" '$2 == ref { print $1; found = 1; exit } END { exit !found }' .git/packed-refs
}

service_containers() {
  docker ps -aq \
    --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.service=$1"
}

running_containers() {
  docker ps -q --filter status=running \
    --filter "label=com.docker.compose.project=$project" \
    --filter "label=com.docker.compose.service=$1"
}

wait_healthy() {
  container=$1
  waited=0
  while :; do
    state=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$container")
    case "$state" in
      'running healthy' | 'running none') return 0 ;;
      'running starting') ;;
      *)
        log "container $container is $state"
        return 1
        ;;
    esac
    if [ "$waited" -ge "$health_timeout_seconds" ]; then
      log "container $container is still $state after ${health_timeout_seconds}s"
      return 1
    fi
    sleep 1
    waited=$((waited + 1))
  done
}

roll() {
  service=$1
  old=$(service_containers "$service")
  if [ -z "$old" ]; then
    log "$service: first start"
    compose up -d --no-deps --wait "$service"
    return
  fi

  log "$service: starting the new container beside $(printf '%s' "$old" | tr '\n' ' ')"
  compose up -d --no-deps --no-recreate --scale "$service=$(($(printf '%s\n' "$old" | wc -l) + 1))" "$service"
  new=$(service_containers "$service" | grep -vxF "$old" || true)
  [ -n "$new" ] || {
    log "$service: compose created no new container"
    return 1
  }

  if ! wait_healthy "$new"; then
    log "$service: the new container never became healthy; keeping the old one"
    docker logs --tail 50 "$new" >&2 || true
    docker rm -f "$new" >/dev/null
    return 1
  fi

  log "$service: $new is healthy; letting Traefik pick it up"
  sleep "$routing_settle_seconds"
  # A release that passes its first health check and then crashes must not replace the working one.
  state=$(docker inspect -f '{{.State.Status}} {{.State.Restarting}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$new")
  case "$state" in
    'running false healthy' | 'running false none') ;;
    *)
      log "$service: the new container became $state after passing its health check; keeping the old one"
      docker logs --tail 50 "$new" >&2 || true
      docker rm -f "$new" >/dev/null
      return 1
      ;;
  esac
  for container in $old; do
    # docker stop honours the stop_grace_period compose stored on the container.
    docker stop "$container" >/dev/null
    docker rm "$container" >/dev/null
  done
  log "$service: replaced"
}

if ! BRAWLTOME_IMAGE_TAG=$(release_commit) || [ -z "$BRAWLTOME_IMAGE_TAG" ]; then
  log 'cannot read the release commit from .git/HEAD; set BRAWLTOME_IMAGE_TAG to deploy a specific commit'
  exit 1
fi

# the tag names a pushed image, so anything but a full lowercase sha (a branch name, a short sha) is a mistake
case "$BRAWLTOME_IMAGE_TAG" in
  *[!0-9a-f]*) release_commit_is_valid=0 ;;
  *) release_commit_is_valid=1 ;;
esac
if [ "$release_commit_is_valid" = 0 ] || [ "${#BRAWLTOME_IMAGE_TAG}" -ne 40 ]; then
  log "release commit '$BRAWLTOME_IMAGE_TAG' is not a 40-character sha"
  exit 1
fi

export BRAWLTOME_IMAGE_TAG
log "deploying release $BRAWLTOME_IMAGE_TAG"

# <service>: prints the image reference compose runs the service from. Service names equal the Dockerfile targets, and
# the rendered-topology check fails CI when compose.yml uses any other reference, so the two cannot drift.
service_image() {
  printf 'ghcr.io/nicktacke/brawltome-%s:%s\n' "$1" "$BRAWLTOME_IMAGE_TAG"
}

# Every service the deploy may replace: the migration runs once below and postgres is never recreated here.
app_services=$(compose config --services | grep -vx -e migration -e postgres)

log 'remembering the running images in case the release has to be rolled back'
# Once the release images are pulled, the running release's image may be untagged (a locally built one always is) and a
# prune could delete it after its container is replaced. The :previous tag keeps it, whichever way it was made.
for service in $app_services; do
  current=$(running_containers "$service" | head -n 1)
  if [ -n "$current" ]; then
    docker tag "$(docker inspect -f '{{.Image}}' "$current")" "$project-$service:previous"
  else
    # A tag left by an older deploy is not what runs now and must never be restored.
    docker rmi "$project-$service:previous" >/dev/null 2>&1 || true
  fi
done

log 'pulling the release images while the current release keeps serving'
# shellcheck disable=SC2086
if ! compose pull --quiet $app_services migration; then
  log "pull failed for release $BRAWLTOME_IMAGE_TAG: its images may not be pushed yet, or GHCR needs the packages public"
  exit 1
fi

log 'ensuring PostgreSQL is up'
# Never recreate the database during a rolling deploy. A rebuilt postgres image gets a new ID, and a plain `up`
# restarted PostgreSQL mid-deploy so the serving release failed requests with CONNECT_TIMEOUT (2026-10-08 16:46 UTC).
# Image or config changes for postgres are applied in a maintenance window instead.
compose up -d --no-deps --no-recreate --wait postgres

log 'running migrations against the live database'
compose up --no-deps --no-log-prefix --exit-code-from migration migration

for service in "$@"; do
  roll "$service"
done

# <service...>: recreates the named services whose image or configuration changed. Never name a rolling service when its
# image tag may differ from what it runs: compose would stop the serving container before the replacement is healthy.
converge() {
  compose up -d --remove-orphans --no-deps --wait --wait-timeout "$health_timeout_seconds" "$@"
}

log 'converging the remaining services'
# The migration already ran above; naming every other service keeps compose from running it a second time.
# shellcheck disable=SC2086
converge $app_services

# Requests a URL from inside a container with the runtime its image ships (the images have neither curl nor wget) and
# succeeds only on HTTP 200. The deploy container cannot rely on public DNS, and bypassing Traefik makes each check
# hit the new container itself rather than whichever one Traefik picked. With a fourth argument, the request sends the
# internal secret read from that file inside the container, so the secret never appears on a command line; fetch
# drops the file's trailing newline from the header.
probe() {
  docker exec "$1" "$2" -e "fetch('$3', { headers: secretHeaders('${4:-}'), signal: AbortSignal.timeout($((smoke_request_timeout_seconds * 1000))) }).then(
    (response) => { if (response.status !== 200) { console.error('HTTP ' + response.status); process.exit(1) } process.exit(0) },
    (error) => { console.error(String(error)); process.exit(1) })
function secretHeaders(file) {
  return file ? { 'x-internal-secret': require('node:fs').readFileSync(file, 'utf8') } : {}
}"
}

# <service> <runtime> <path> [secret file]: probes every running container of the service on its port 3000.
probe_service() {
  smoke_containers=$(running_containers "$1")
  [ -n "$smoke_containers" ] || {
    printf '%s\n' "no running $1 container"
    return 1
  }
  for smoke_container in $smoke_containers; do
    probe "$smoke_container" "$2" "http://127.0.0.1:3000$3" "${4:-}" || return 1
  done
}

# <description> <command...>: retries the command until it passes or the smoke budget is spent.
smoke_check() {
  smoke_name=$1
  shift
  while :; do
    if smoke_output=$("$@" 2>&1); then
      log "smoke: $smoke_name ok"
      return 0
    fi
    if [ "$(date +%s)" -ge "$smoke_deadline" ]; then
      log "smoke: $smoke_name FAILED: $smoke_output"
      return 1
    fi
    sleep "$smoke_retry_seconds"
  done
}

# Runs every check, even after one fails, so the log shows the whole picture.
smoke() {
  smoke_deadline=$(($(date +%s) + smoke_timeout_seconds))
  smoke_failed=0
  smoke_check 'api /health/ready' probe_service api bun /health/ready || smoke_failed=1
  smoke_check 'site renders /privacy' probe_service site bun /privacy || smoke_failed=1
  # the first page of the global 1v1 board, an internal read, so it sends the api's own internal secret
  smoke_check 'api leaderboard read' probe_service api bun \
    '/v1/leaderboards/1v1/all?page=1' /run/secrets/internal_api_secret ||
    smoke_failed=1
  if [ "$force_smoke_failure" = 1 ]; then
    log 'smoke: failing on purpose (DEPLOY_SMOKE_FORCE_FAILURE=1)'
    smoke_failed=1
  fi
  return "$smoke_failed"
}

# <rolling service...>: the app services not named.
services_except() {
  for candidate in $app_services; do
    case " $* " in
      *" $candidate "*) ;;
      *) printf '%s\n' "$candidate" ;;
    esac
  done
}

# <rolling service...>: points each service's release image tag back at its :previous image, rolls the public services back
# the same way they rolled forward and recreates the rest. Fails without changing anything when a public service has
# no previous image (first deploy), and fails after restoring what it could when a step fails. A service whose tag
# cannot be pointed back keeps running this release untouched. A public service whose
# previous image does not come up healthy keeps its current containers serving, and its tag is pointed back at the
# image they run so no later `compose up` replaces them with the image that just failed.
rollback() {
  for service in "$@"; do
    docker image inspect "$project-$service:previous" >/dev/null 2>&1 || {
      log "rollback: no previous $service image (first deploy?); leaving this release in place"
      return 1
    }
  done
  rollback_failed=0
  # Services whose tag still points at this release. They are neither rolled nor converged: both would use the tag,
  # and `set -e` does not stop a failed command here because the caller runs rollback under `if !`.
  untagged=
  for service in $app_services; do
    if ! docker image inspect "$project-$service:previous" >/dev/null 2>&1; then
      log "rollback: no previous $service image; it keeps running this release"
      continue
    fi
    release_image=$(service_image "$service")
    docker tag "$project-$service:previous" "$release_image" || {
      log "rollback: could not point $release_image at the previous image; $service keeps running this release"
      rollback_failed=1
      untagged="$untagged $service"
    }
  done
  for service in "$@"; do
    case " $untagged " in
      *" $service "*) continue ;;
    esac
    roll "$service" || {
      log "rollback: $service could not be restored; it keeps running this release"
      rollback_failed=1
      serving=$(running_containers "$service" | head -n 1)
      if [ -n "$serving" ]; then
        release_image=$(service_image "$service")
        docker tag "$(docker inspect -f '{{.Image}}' "$serving")" "$release_image" ||
          log "rollback: could not point $release_image back at the image $serving runs"
      fi
    }
  done
  # The public services are left out: they were rolled above, and naming one whose rollback failed would make compose
  # stop its serving container to recreate it on the image that just failed its health check.
  # shellcheck disable=SC2086
  remaining=$(services_except "$@" $untagged)
  if [ -n "$remaining" ]; then
    log 'rollback: recreating the remaining services on their previous images'
    # shellcheck disable=SC2086
    converge $remaining || rollback_failed=1
  fi
  return "$rollback_failed"
}

if [ "${DEPLOY_SMOKE:-1}" = 0 ]; then
  log 'smoke checks skipped (DEPLOY_SMOKE=0)'
  log 'done'
  exit 0
fi

log 'smoke-testing the new release'
# The forced failure applies to the new release only, so the check after a rollback reports the real state.
force_smoke_failure=${DEPLOY_SMOKE_FORCE_FAILURE:-0}
if smoke; then
  log 'done'
  exit 0
fi

log 'SMOKE CHECKS FAILED: rolling back to the previous release'
force_smoke_failure=0
if ! rollback "$@"; then
  log 'ROLLBACK INCOMPLETE: check which image each container runs (docker ps) before deploying again'
elif smoke; then
  log 'ROLLED BACK: the previous release is serving again and passes the smoke checks'
else
  log 'ROLLED BACK, but the previous release fails the smoke checks too; the cause may lie outside the release'
fi
exit 1

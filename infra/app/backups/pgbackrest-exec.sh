#!/bin/sh
# Runs pgbackrest for the brawltome stanza inside the running PostgreSQL container, where its config and R2 secrets
# are. Installed as brawltome-pgbackrest, for example: brawltome-pgbackrest info
set -eu

project=${COMPOSE_PROJECT:-compose-program-virtual-microchip-uqxbrw}

# a copy started with docker run inherits the project and service labels from the image; compose itself sets oneoff
containers=$(docker ps -q --filter status=running \
  --filter "label=com.docker.compose.project=$project" \
  --filter label=com.docker.compose.service=postgres \
  --filter label=com.docker.compose.oneoff=False)
count=$(printf '%s\n' "$containers" | grep -c . || true)
[ "$count" -eq 1 ] || {
  printf 'expected one running postgres container in compose project %s, found %s\n' "$project" "$count" >&2
  exit 1
}

exec docker exec "$containers" pgbackrest --stanza=brawltome "$@"

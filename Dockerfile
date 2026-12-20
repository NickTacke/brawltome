FROM postgres:16.16-alpine3.25@sha256:e7642ac3e515e24afb33f63eb6a21f3326e4c0ae6110129f5ef206ee48502c93 AS postgres
LABEL org.opencontainers.image.description="Brawlhalla player tracking" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.source="https://github.com/NickTacke/brawltome" \
      org.opencontainers.image.title="BrawlTome" \
      org.opencontainers.image.url="https://brawltome.app"
# The package pulls in Alpine's PostgreSQL 19 as a dependency. It goes unused: this image's PostgreSQL 16 in
# /usr/local/bin comes first on PATH, and pgBackRest runs no PostgreSQL binaries.
RUN apk add --no-cache pgbackrest=2.60.1-r0
COPY --chmod=0444 infra/app/postgres/pgbackrest.conf /etc/pgbackrest/pgbackrest.conf
COPY --chmod=0555 infra/app/postgres/10-runtime-role.sh /docker-entrypoint-initdb.d/10-runtime-role.sh
COPY --chmod=0444 infra/app/postgres/20-pg-stat-statements.sql /docker-entrypoint-initdb.d/20-pg-stat-statements.sql
# Defaults (128 MB shared_buffers) left a 112 GB database at a ~60% cache hit ratio with 475 GB of temp spills.
# Sized for the 6 GB container limit in infra/app/compose.yml.
# WAL goes to R2 through pgBackRest (docs/operations/restore.md). With 5-minute checkpoints, full-page images were 92%
# of the 26 GB of WAL a day (pg_waldump, 2026-12-20); longer checkpoints and lz4 cut that. archive_timeout caps how
# much a restore can lose when little is written.
CMD ["postgres", \
     "-c", "shared_buffers=1536MB", \
     "-c", "effective_cache_size=4GB", \
     "-c", "work_mem=16MB", \
     "-c", "maintenance_work_mem=256MB", \
     "-c", "random_page_cost=1.1", \
     "-c", "effective_io_concurrency=200", \
     "-c", "track_io_timing=on", \
     "-c", "shared_preload_libraries=pg_stat_statements", \
     "-c", "wal_compression=lz4", \
     "-c", "checkpoint_timeout=30min", \
     "-c", "max_wal_size=4GB", \
     "-c", "min_wal_size=1GB", \
     "-c", "archive_mode=on", \
     "-c", "archive_command=pgbackrest --stanza=brawltome archive-push %p", \
     "-c", "archive_timeout=5min"]

FROM postgres AS dead-letter-role
COPY --chmod=0555 infra/app/postgres/configure-dead-letter-role.sh /usr/local/bin/configure-dead-letter-role
ENTRYPOINT ["/usr/local/bin/configure-dead-letter-role"]
CMD []

FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS base
LABEL org.opencontainers.image.description="Brawlhalla player tracking" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.source="https://github.com/NickTacke/brawltome" \
      org.opencontainers.image.title="BrawlTome" \
      org.opencontainers.image.url="https://brawltome.app"
WORKDIR /app

FROM base AS install
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/desktop/package.json apps/desktop/
COPY apps/discord-bot/package.json apps/discord-bot/
COPY apps/replay-worker/package.json apps/replay-worker/
COPY apps/site/package.json apps/site/
COPY apps/web/package.json apps/web/
COPY packages/bhapi/package.json packages/bhapi/
COPY packages/telemetry/package.json packages/telemetry/
COPY packages/modules/accounts/package.json packages/modules/accounts/
COPY packages/modules/analytics/package.json packages/modules/analytics/
COPY packages/modules/player/package.json packages/modules/player/
COPY packages/modules/clan/package.json packages/modules/clan/
COPY packages/modules/ranking/package.json packages/modules/ranking/
COPY packages/modules/request-admission/package.json packages/modules/request-admission/
COPY packages/modules/queue/package.json packages/modules/queue/
COPY packages/modules/replay-analysis/package.json packages/modules/replay-analysis/
COPY packages/modules/replay-api/package.json packages/modules/replay-api/
COPY packages/modules/replays/package.json packages/modules/replays/
COPY packages/modules/statistics/package.json packages/modules/statistics/
COPY packages/modules/discovery/package.json packages/modules/discovery/
COPY packages/modules/esports/package.json packages/modules/esports/
COPY packages/modules/match-insights/package.json packages/modules/match-insights/
COPY packages/game-data/package.json packages/game-data/
COPY packages/replay-player/package.json packages/replay-player/
COPY packages/replay-core/package.json packages/replay-core/
COPY packages/api-client/package.json packages/api-client/
COPY packages/replay-viewer/package.json packages/replay-viewer/
COPY packages/foundation/package.json packages/foundation/
COPY packages/contracts/package.json packages/contracts/
COPY tooling/analytics-review/package.json tooling/analytics-review/
COPY tooling/architecture/package.json tooling/architecture/
COPY tooling/database-migrations/package.json tooling/database-migrations/
# bun has intermittently failed extracting large tarballs (e.g. next) at the default network concurrency.
RUN bun install --frozen-lockfile --network-concurrency 16 || bun install --frozen-lockfile --network-concurrency 16

FROM base AS build
# the whole install stage, so any workspace's nested node_modules come along
COPY --from=install /app .
COPY . .

# one layer of app files that every Bun service image shares, so a server pulls it once
FROM base AS runtime
COPY --from=build /app .
USER bun

FROM runtime AS migration
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["migration"]

FROM runtime AS dead-letter-cli
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh", "dead-letter-cli"]

FROM runtime AS api
STOPSIGNAL SIGTERM
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["api"]

FROM runtime AS operations-worker
STOPSIGNAL SIGTERM
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["operations-worker"]

FROM runtime AS discord-bot
STOPSIGNAL SIGTERM
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["discord-bot"]

# runs on the replay VM, not with the other services: bh-native is built against Ubuntu 24.04's glibc (2.39), newer
# than the Debian one under oven/bun, so this stage is Ubuntu with Bun copied in. The worker uses only Bun's own APIs.
FROM ubuntu:24.04@sha256:2198e4c65076e9cb0b3d695219df667c0e3b0072da64ca3c2648aca17dcecaf5 AS replay-worker
COPY --from=base /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY --from=build /app/apps/replay-worker/src apps/replay-worker/src
USER nobody
STOPSIGNAL SIGTERM
ENTRYPOINT ["bun", "run", "apps/replay-worker/src/index.ts"]

FROM build AS web-build
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ARG NEXT_PUBLIC_ANALYTICS_ENABLED=false
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
ENV NEXT_PUBLIC_ANALYTICS_ENABLED=$NEXT_PUBLIC_ANALYTICS_ENABLED
RUN test -n "$NEXT_PUBLIC_API_URL" && bun run --filter @brawltome/web build

FROM node:22.14.0-bookworm-slim@sha256:1c18d9ab3af4585870b92e4dbc5cac5a0dc77dd13df1a5905cea89fc720eb05b AS web
LABEL org.opencontainers.image.description="Brawlhalla player tracking" \
      org.opencontainers.image.licenses="GPL-3.0-only" \
      org.opencontainers.image.source="https://github.com/NickTacke/brawltome" \
      org.opencontainers.image.title="BrawlTome" \
      org.opencontainers.image.url="https://brawltome.app"
WORKDIR /app
ENV HOSTNAME=0.0.0.0
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /app/apps/web/public ./apps/web/public
COPY --from=web-build --chown=node:node /app/infra/app/run-with-secrets.sh ./infra/app/run-with-secrets.sh
COPY --from=web-build --chown=node:node /app/infra/app/web-server.cjs ./infra/app/web-server.cjs
USER node
STOPSIGNAL SIGTERM
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["web"]

FROM build AS site-build
RUN bun run --filter @brawltome/site build
# vite leaves the npm imports in the server output, bundling them keeps node_modules out of the runtime image
RUN bun build apps/site/dist/server/server.js \
      --target=bun \
      --splitting \
      --define 'process.env.NODE_ENV="production"' \
      --outdir=apps/site/dist/server-bundle

FROM base AS site
ENV NODE_ENV=production
ENV PORT=3000
COPY --from=site-build --chown=bun:bun /app/apps/site/dist/client ./apps/site/dist/client
COPY --from=site-build --chown=bun:bun /app/apps/site/dist/server-bundle ./apps/site/dist/server
COPY --from=site-build --chown=bun:bun /app/infra/app/run-with-secrets.sh ./infra/app/run-with-secrets.sh
COPY --from=site-build --chown=bun:bun /app/infra/app/site-server.ts ./infra/app/site-server.ts
USER bun
STOPSIGNAL SIGTERM
ENTRYPOINT ["/bin/sh", "infra/app/run-with-secrets.sh"]
CMD ["site"]

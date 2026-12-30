# Contributing to BrawlTome

BrawlTome tracks Brawlhalla players: profiles, rankings, clans, rating history, a Discord bot, and a Windows overlay.
The live site is https://brawltome.app. Read `README.md` for setup, then this guide for how the repo works in practice.
What to work on next is in [`docs/ROADMAP.md`](docs/ROADMAP.md). How the modules fit together is in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Repository map

| Path | What lives there |
| --- | --- |
| `apps/api` | Hono + oRPC API **and** the operations worker (`dev:operations-worker`); loads the modules listed in `src/modules.ts` and `src/worker-modules.ts` |
| `apps/site` | TanStack Start site that serves brawltome.app |
| `apps/discord-bot` | discord.js slash-command bot (`/player`, `/clan`, `/status`) |
| `apps/replay-worker` | Parses uploaded replays with bh-native on the replay VM (deployed from the private `ax42-infra` repo) |
| `apps/desktop` | Tauri Windows overlay; `detection/` is a private submodule, Windows only |
| `packages/modules/*` | Domain modules (`@brawltome/<name>`): accounts, analytics, api-keys, clan, desktop-sign-in, discovery, esports, match-insights, player, queue, ranking, replays, request-admission, statistics. Each owns its schema and migrations, and exposes one `index.ts` with a `<name>Module` object; layout in [`packages/modules/README.md`](packages/modules/README.md). `match-insights` is the exception: only functions that work out what the match page shows from a parsed replay, with no tables and no `<name>Module` |
| `packages/foundation` | Shared database client, the migration and module types, and the migration runner (`@brawltome/foundation/migrations`, which only tooling and tests may import) |
| `packages/bhapi` | Brawlhalla API client (V0 keyed, V1 keyless) |
| `packages/s3` | S3 client: the R2 object store for the api's replay files and art |
| `packages/contracts` | Schemas of the API's answers, and the OpenAPI document + Rust client generated from the desktop app's ones (CI checks they are up to date) |
| `packages/api-client` | `@brawltome/api-client`, the client of the public API, published to npm; imports no workspace package |
| `packages/replay-core` | `@brawltome/replay-core`, published to npm: plays a replay timeline back without art (poses, objects, the game's camera). The match page and the viewer share it |
| `packages/replay-art` | Loads and draws BrawlTome's converted game art, for the match page and `packages/match-drawing`. Not published |
| `packages/match-drawing` | Draws one moment of a match on a canvas, for every package that shows one. Not published: the viewer's and the game player's builds bundle it in, so it stays a dev dependency there |
| `packages/match-sound` | Plays a match's sounds with its clock, from the game's sound library. Not published: the viewer's build bundles it in |
| `packages/replay-viewer` | `@brawltome/replay-viewer`, published to npm: the React replay viewer partner sites use, in BrawlTome's art |
| `packages/game-core` | `@brawltome/game-core`, published to npm: runs the real game a step at a time without a picture, in a worker, Node or Bun. The game's files come from an address or a folder and are never in this repo |
| `packages/game-player` | `@brawltome/game-player`, published to npm: shows a combo or an exercise and lets people try it in the real game, on `packages/game-core` |
| `packages/game-data`, `packages/telemetry` | Static game data; OpenTelemetry + metrics helpers |
| `tooling/architecture` | Dependency and module-boundary rules (`bun run architecture:check`) |
| `tooling/database-migrations` | `migrate` command, the list of modules it migrates and the check that no deployed migration went missing |
| `tooling/analytics-review` | Weekly product analytics review from Loki |
| `infra/app` | Production compose, zero-downtime `deploy.sh`, Postgres storage, pgBackRest backups |
| `infra/observability` | Prometheus, Alertmanager, Loki, Tempo, Grafana, OTel collector |
| `docker-compose.yml` | Local development Postgres only (production is `infra/app/compose.yml`) |

## Commands

```bash
bun run lint            # oxlint, then biome for formatting and CSS
bun run typecheck       # bun check, with TypeScript 7 rules; editors use the TypeScript 5.9 in node_modules
bun test                # Postgres-backed tests need Docker
bun run architecture:check
bun run infra:app:check
bun run infra:observability:check   # slow; run when touching infra/observability or packages/telemetry
bash infra/app/tests/pgbackrest-end-to-end.sh   # backup and restore test against a local S3; run when touching them
```

Lint is oxlint with Cloudflare's rule set (`oxlint.config.mts`), including the type-aware rules and the blank-line rule
from `@stylistic`. Biome formats everything and lints CSS. Fix the code rather than silencing a rule: there are no
inline disables. When a rule doesn't fit, turn it off in `oxlint.config.mts` for the files it doesn't fit, with a
one-line reason. `bun run lint:fix` applies the safe fixes.

A Postgres test gets its own migrated database from `createTestDatabase` in `@brawltome/foundation/testing`, which only
test files may import. Test files run in parallel, so a test never drops something the whole server shares, like a
role. `createTestDatabase` creates the production roles once, and CI creates them before the tests start. To check
that a query uses an index on the generic plan Postgres caches for it, capture its statement with `captureStatements`
and read the plan with `genericPlanNodes`, from the same import.

Dead-lettered work is inspected and replayed with `bun run operations:dead-letters <list|inspect|replay|discard>`. It
needs `DEAD_LETTER_DATABASE_URL` plus `DEAD_LETTER_OPERATOR_TOKEN` and `DEAD_LETTER_OPERATOR_TOKENS` (see
`packages/modules/queue/operator-auth.ts`), e.g. `bun run operations:dead-letters list`.

CI (`.github/workflows/ci.yml`) runs lint, typecheck, migrations, tests, contracts, architecture and infra checks.
The tests run in six shards of two workers each, which leaves room on the four-core runner for Postgres and the
processes the tests start. The shards are split by the per-file times in `.github/test-timings.json`. When they drift
apart, refresh it with `bun test --timings=.github/test-timings.json --update-timings`.
`observability-ci.yml` runs when `infra/observability/**`, `infra/rendered-topology.ts`, `packages/telemetry/**` or root
dependency/TS config change; `desktop-ci.yml` (Windows) when `apps/desktop/**`, `packages/contracts/rust/**`, the lobby
fixtures its tests read, `.gitmodules` or root dependency/TS config change. Check each workflow's `paths` before
assuming a change is covered. The observability job starts a real pipeline in Docker
(`infra/observability/tests/synthetic-pipeline.sh`) and now and then fails there on its own; rerun the failed job before
looking for a cause in the change.

### The published api client

`packages/api-client` types its answers from the public OpenAPI document, which `bun run api-client:generate` writes
from the local router into `src/generated/`. Run it after changing a public procedure or its schemas; CI fails while
the generated files are out of date. To publish, bump `version` in its `package.json`, merge, then push the tag
`api-client-v<version>` on that commit: `.github/workflows/api-client-publish.yml` stages it on npm with provenance.
It goes live once a maintainer approves it under Staged Packages on npmjs.com (or `npm stage approve <id>`), with 2FA.

### The published replay and game packages

`packages/replay-core`, `packages/replay-viewer`, `packages/game-core` and `packages/game-player` publish the same
way, each with the tag `<package>-v<version>`. Their workflows stage the version on npm; it goes live once a
maintainer approves it under Staged Packages on npmjs.com (or `npm stage approve <id>`), with 2FA. Publish a core
first when another one needs a new version of it: `game-player` needs both cores, `replay-viewer` and `game-core` need
`replay-core`. Inside the repo they all resolve to their source through the root `tsconfig.json` paths, so the site
and the demos never need a build.

The first version of a new package can't come from its workflow, as npm only trusts a workflow for a package it has.
Make the tarball with the workflow's own steps, stage it from a maintainer's npm login, approve it, and then set up the
trusted publisher shortly before the next version, as it lapses when nothing is published within two days.

## Production

- Hosting: one Dokploy VM (`ssh dokploy`), panel at panel.aidey.app. Cloudflare in front of `brawltome.app`,
  `api.brawltome.app` and `observability.brawltome.app` (Grafana).
- **Every push to `master` deploys the app once CI passes.** CI builds each image as `<sha>-candidate` while the
  checks run, promotes them to `ghcr.io/nicktacke/brawltome-<target>:<sha>` when every check is green, then asks
  Dokploy to deploy (autodeploy is off). `infra/app/deploy.sh` pulls those images, migrates while the old release
  still serves, then swaps api/site when healthy. A failed check means no deploy.
- Dokploy always deploys the current `master` head. To retry a failed deploy, rerun the `deploy` job of the latest
  `master` run; rerunning an older run still deploys the head. To go back to an older commit, revert on `master`.
  Never deploy from the Dokploy panel while a CI deploy is running. How to check a deploy and which changes need
  care is in [`docs/operations/deploys.md`](docs/operations/deploys.md).
- The observability stack deploys separately from an immutable `observability-<sha>` tag:
  `bun run infra:observability:deploy` (see `infra/observability/deploy-via-dokploy.sh` for the required env).
- The pgBackRest timers and storage helpers are host installs (`infra/app/backups/install-pgbackrest.sh`,
  `infra/app/storage/`), not part of a deploy. Restores and the backup setup are in
  [`docs/operations/restore.md`](docs/operations/restore.md).
- Alerting: see [`docs/operations/alerts.md`](docs/operations/alerts.md).
- The desktop app is released by a `v*` tag, after a rehearsal that installs, uses and updates it on Windows: see
  [`docs/operations/desktop-releases.md`](docs/operations/desktop-releases.md).
- Database connections: the API shares one client between its modules and the worker opens three by role (main, lease
  renewals, discovery), sized in `apps/api/src/database-pools.ts`. postgres.js adds one LISTEN connection beside the
  API's and the worker's main client. With `c` = `OPERATIONS_TOTAL_CONCURRENCY` (default 8, at most 23):

  | client | connections |
  |---|---|
  | API (`brawltome-api`) | 20 + 1 listener |
  | worker main (`brawltome-operations-worker`) | c + 4, + 1 listener |
  | worker lease renewals (`brawltome-operations-worker-renewals`) | c |
  | worker discovery (`brawltome-operations-worker-discovery`) | 3 |
  | migration runner | 1 |

  The discovery pool keeps one connection more than the projection operations that use it, because a reconciliation
  can hold one connection while it waits for another; so `OPERATIONS_PROJECTION_CONCURRENCY` is at most 2.

  A deploy runs two APIs beside one worker (the worker is replaced, never overlapped), so the runtime role needs at
  most `2 × 21 + (c + 5) + c + 3 = 50 + 2c`: 96 at c = 23. Postgres allows 100 connections but keeps 3 for
  superusers, and `brawltome_runtime` isn't one, so the runtime role gets 97.
  With the migration runner the total is 97, under 100.
  `apps/api/tests/database-pools.test.ts` computes these numbers from the pool sizes and fails until this table and
  text match them.

## Rules that are easy to break

- **Migrations must be backward compatible** with the release still serving during the swap: add first, drop or rename
  only in a later release.
- **Never let a deploy recreate Postgres.** `deploy.sh` uses `--no-recreate` for it; image or config changes need a
  deliberate maintenance-window restart. Postgres does not start without its pgBackRest secret file
  (`/var/lib/brawltome-secrets/pgbackrest-repo.conf`).
- Traefik labels in `infra/app/compose.yml` hard-code Dokploy's generated router names. Recreating a domain in
  Dokploy means updating those labels.
- Postgres `max_connections` is 100 and a deploy briefly runs two APIs; see the connection budget under Production
  before adding a client or changing a pool size.
- Modules share their process's client. Never hold a transaction open while calling another module or another query
  on the same client: each such call needs a second connection, and enough of them at once exhaust the pool.
- Postgres data is on its own loop-mounted ext4 image (`/srv/brawltome/postgres`); host `df` does not show it.
- Brawlhalla V0 rate-limits short bursts well below its 180/15 min budget: smooth new V0 traffic, don't just budget it.
  V0 returns 503 during maintenance; the worker pauses the source.
- Never add `.strict()` to a `/desktop/v1` schema or an enum to one of its answers: the generated Rust types would
  then fail on a field or value that installed apps don't know yet. Add a field instead.

## Modules

- A module's `index.ts` is its only public surface. Import `@brawltome/<name>`, never a path inside it.
- Don't read or write another module's tables. Call what that module exports.
- Migrations live in the module that owns the table. When one needs another module's table first, list its identity in
  `requires`. A new migration is a file in the module's `migrations/` folder, imported in the module's `index.ts` and
  added to the `migrations` array its `<name>Module` passes on: the runner only reads that array. There is no central
  list; the order comes from `predecessor` and `requires`.
  `architecture:check` fails on a new migration that names another module's schema without such a `requires`.
- A new module is added to the three module lists, to `tooling/architecture/src/current-policy.ts` and to
  `tooling/architecture/tests/module-surfaces.test.ts`, with a dev dependency on it in
  `tooling/architecture/package.json`. The `Dockerfile` also needs a `COPY packages/modules/<name>/package.json` line,
  or the image's frozen install breaks.

## Working conventions

- Branch from `master`, one PR per change, conventional commit titles (`fix(worker): …`, `feat(site): …`).
- Prefer differentiators (overlay, replays, freshness) over copying competitor features.
- A new legend needs regenerated game data, an avatar and a route: see
  [`docs/operations/new-legend.md`](docs/operations/new-legend.md).

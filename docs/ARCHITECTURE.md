# Architecture

BrawlTome is one Postgres database, one API process, one operations worker and the apps around them. This page covers
how the backend code is split into modules and how those modules are loaded and migrated. For setup see
[`README.md`](../README.md); for working rules see [`CONTRIBUTING.md`](../CONTRIBUTING.md).

The [diagram in the README](../README.md#architecture) shows how the parts connect. In production, Cloudflare and Traefik
sit in front of the site and the API. The replay worker runs on a machine of its own and only talks to the API.

## Modules

The domain code lives in `packages/modules/<name>`, published inside the repo as `@brawltome/<name>`. Each module owns
one Postgres schema and the migrations that create it, and exposes one `index.ts`. `replays` has a
second one, `replay_api`, with only views on tables that moved out of it; a later migration drops it.

| Module | Schema | Owns |
| --- | --- | --- |
| `accounts` | `accounts` | Discord sign-in, pinned players, themes, primary player verification |
| `analytics` | `analytics` | Counting site visits and events, and the daily secret behind the visitor keys |
| `api-keys` | `api_keys` | Keys to the public API, and the accounts and invited sites they belong to |
| `clan` | `clans` | Clan profiles and refreshes, and the guilds in the public API ([reference](https://api.brawltome.app/docs/reference/guilds)) |
| `desktop-sign-in` | `desktop_sign_in` | Signing the Windows app in: the links approved on the site and the tokens of signed-in PCs |
| `discovery` | `discovery` | The index behind the player and clan search |
| `esports` | `esports` | Esports results for a player, from Brawltools |
| `player` | `players` | Profiles, career and ranked stats, standings and rating history, freshness, name verification, and the players in the public API ([reference](https://api.brawltome.app/docs/reference/players)) |
| `queue` | `queue` | The job queue: leases, scheduling, dead letters |
| `ranking` | `rankings` | Leaderboard snapshots and their retention |
| `replays` | `replays` | Replay files, parse jobs, matches, the art the match page draws, and the replays in the public API ([reference](https://api.brawltome.app/docs/reference/replays)) with how many each client may send |
| `request-admission` | `request_admission` | Rate limits for visitors and for the Brawlhalla API budget |
| `statistics` | `statistics` | The season's legend picks and win rates, each legend's best players and a player's place among them in the public API ([reference](https://api.brawltome.app/docs/reference/legends)), and what the old collector stored |

Every `index.ts` exports a `<name>Module` object:

```ts
export const rankingModule = {
  name: 'ranking',
  dependsOn: ['queue'],
  migrations,
} satisfies BrawltomeModule
```

`dependsOn` lists the modules that must be loaded beside it. At run time that, plus the optional `routes` and
`publicApi` described under API, is all a module registers: the rest of `index.ts` is plain exports, mostly `createPostgres<Thing>(database)`
factories. Adding a module to the build checks is a separate step, listed under Checks.

Modules are rebuilt one at a time. Until then a module keeps its old layout; see
[`packages/modules/README.md`](../packages/modules/README.md) for the target one.

## Shared code

`@brawltome/foundation` (`packages/foundation`) is what every module builds on:

- `createDatabase` and the `Database` and `Sql` types, a thin wrapper over postgres.js
- the `Transaction` type and `readOnlySnapshot`, the options for reads that have to agree with each other
- `jsonb()` and `json()`, the column builders for json in drizzle tables
- `parsePositiveInteger`, `parseBoundedInteger` and `requirePositiveInteger` for reading config
- `createReadCache`, which shares one slow read between callers and keeps its last answer when a refresh fails
- `readRetryAfterSeconds`, for the clients of outside APIs
- the `Migration` type
- `BrawltomeModule`, `ModuleRuntime` and `checkModuleList`
- `publicProcedure` and `internalProcedure`, the oRPC bases for a module's procedures
- `@brawltome/foundation/migrations`, the migration runner: `orderMigrations`, `runMigrations`, `migratePostgres`,
  `deployedOrder` and the plan and checksum helpers. Only tooling packages and test files may import it, so
  production migrates only through `tooling/database-migrations`, which also refuses to run when a module lost a
  migration production already ran.
- `@brawltome/foundation/testing`, which has `createTestDatabase` and `expectTablesMatchDatabase`. The latter checks
  a module's drizzle tables against its migrated schema. Only test files may import it.

Tables use `timestamptz`, never `timestamp`: postgres.js reads a `timestamp` in the process's local time zone. A
`jsonb` or `json` column in a drizzle table uses foundation's `jsonb()` or `json()`. drizzle's own builders encode the
value and the shared client encodes it again, so the database would store a JSON string.

`@brawltome/bhapi` is the Brawlhalla API client. `@brawltome/s3` is the S3 client: the api keeps replay files and art
in R2 through its `createS3ObjectStore`, and hands the stores to the modules on their runtime, since a module may
not import an adapter. The store fills replays' `ObjectStore` port. `@brawltome/game-data`, `@brawltome/telemetry`
and `@brawltome/contracts` hold static data, metrics helpers and the generated contracts.

## How processes load modules

Each process has a list of the modules it needs:

| Process | List |
| --- | --- |
| API | `apps/api/src/modules.ts` (`apiModules`) |
| Operations worker | `apps/api/src/worker-modules.ts` (`workerModules`) |
| `bun run db:migrate` | `tooling/database-migrations/src/modules.ts` (`migrationModules`) |

The worker leaves out `replays`, `desktop-sign-in` and `analytics`; the other two lists have every module.
`migrationModules` also keeps the migrations of two retired modules, `legacy-v2` and `replay-analysis`, in
`tooling/database-migrations/src/`, because production has applied them. At start-up `serve.ts` and
`operations-worker.ts` call `checkModuleList` on their list, which fails on a duplicate name, a missing dependency, a
dependency cycle, migrations under more than one owner name in a module, or one owner name shared by two modules. A
module that took over another one's migrations names it in `formerOwners`, because their identities can't change.
They then build the module factories by
hand from one shared database client and pass the modules' migrations to the readiness check, so a process reports
unready until the schema has what it expects.

The API shares one database client between all its modules. The worker opens three clients by role: main, lease
renewals and discovery. Pool sizes and the connection budget are under Production in
[`CONTRIBUTING.md`](../CONTRIBUTING.md#production).

## Migrations

A migration is a typed object (`Migration` in `packages/foundation/migration.ts`) with an `identity` like
`rankings/0002`: the owner name, then four digits. The owner name is the schema name with hyphens instead of
underscores (`refresh-operations/0007`), so it isn't always the module's name: the `queue` module's migrations are
`refresh-operations/`. A database records these identities, so they never change. A migration also has a `predecessor`
in the same module, a `checksum` of its SQL, and optionally `requires`: identities from other modules that must run
first. The files sit in each module's `migrations/` folder.

`db:migrate` runs `tooling/database-migrations/src/cli.ts`. It collects the migrations of every module in
`migrationModules`, orders them with `orderMigrations` from `@brawltome/foundation/migrations`, takes an advisory
lock and applies what is still pending.

The order is:

1. The 84 migrations production had applied before this scheme are listed in
   `packages/foundation/migrations/deployed-order.ts`. That list is frozen: never edit, reorder or extend it.
2. Every later migration comes after its `predecessor` and its `requires`. When several are ready, the one with the
   lowest identity goes first.

There is no central list of migrations any more, but each module still keeps its own. A new migration is a file in
the module's `migrations/` folder that is imported in the module's `index.ts` and added to the `migrations` array
that the `<name>Module` object passes on. The runner only reads that array, so a file that isn't in it never runs. A
new migration that names another module's schema must list one of that module's migrations in `requires`, so that
module's tables exist first.
The runner refuses a changed checksum on an applied migration, a missing predecessor, an unknown `requires` and cycles.

Migrations still have to be backward compatible with the release that serves during a deploy; see
[`CONTRIBUTING.md`](../CONTRIBUTING.md#rules-that-are-easy-to-break).

## Checks

`bun run architecture:check` (`tooling/architecture`) enforces the boundaries:

- A module's `package.json` exports `.`, which is its `index.ts`, and only the subpaths the policy lists for it
  (`allowedExports`). Other packages can't import deeper paths.
- Every package's `./testing` export, such as `@brawltome/replays/testing`, is test-only.
- `@brawltome/foundation/migrations` is for tooling and tests only (`toolingOnlyExports` in the policy). No app or
  module can order or run migrations.
- A module may import only the modules the policy lists for it (`capabilityDependencies` in
  `tooling/architecture/src/current-policy.ts`).
- A module may import `@brawltome/contracts` for the schemas of its procedures. Contracts may not import a module.
- A module's non-test source can't hold SQL that names another module's schema. Modules that fence a write with a
  queue lease call the fence functions `@brawltome/queue` exports, which take the caller's transaction. Deployed
  migrations are skipped; a new migration may name another module's schema only when its `requires` lists a
  migration of that module.
- A module's `domain/` never imports anything else of its own module, nor a package that gives access to a database
  (`databasePackages`: drizzle, postgres, bun and foundation). Type imports count too. It covers the modules in
  `pureDomainModules`, which is every module with a `domain/` except `esports`, whose domain imports types from its
  `source/`, and `queue`, whose domain imports one from its `jobs/`.
- A module's `index.ts` exports no drizzle tables, views or schemas. drizzle queries hold no `schema.table` text, so the
  SQL check above couldn't see another module querying them.
- Every module a module may import is in its `dependsOn`, so an import never points at a module that isn't loaded.

The last two are tests in `tooling/architecture/tests/module-surfaces.test.ts`. The policy file is where a new module
is registered for these checks, along with that test and the three module lists above.

## API

The API is Hono. oRPC (`apps/api/src/orpc`) serves the site and the bot: `/rpc/*` speaks the oRPC protocol, `/v1/*` is
the same router as plain HTTP, and `/openapi.json` is the generated OpenAPI document, which lists only what `/v1`
serves. The site and the bot call `/v1` and parse each answer with the `@brawltome/contracts` schemas. A few plain
routes live in `apps/api/src/routes`.

`/docs` is the public API reference, plain pages that [`apps/api/src/docs`](../apps/api/src/docs/README.md) renders from
`/docs/openapi.json`. That document holds only the procedures tagged with the name of a public section, which a
module sets as `publicApi` (name, title and text); every other route stays out of it. Field descriptions come from the
contract schemas' `.describe()`.

The desktop app has its own routes under `/desktop/v1` (`apps/api/src/routes/desktop-v1.routes.ts`, logic in
`apps/api/src/desktop`). They are public, answer from stored data only and never wait on Brawlhalla. Every request
names the app version in `X-Desktop-Version`; an app older than `DESKTOP_MINIMUM_VERSION` gets `426` with
`{ minimumVersion }`. Their schemas are in `packages/contracts/src/desktop-v1.ts` and are open on purpose: fields
are only added, and the generated Rust types ignore fields they don't know. `/lobby` answers about a match's opponents,
`/valhallans` lists everyone who is Valhallan, since the game's memory and its API stop at Diamond. `/api/overlay` is
the route app 0.1.4 uses and stays as it is until that version is gone.

`/link` and `/link/token` sign the app in: it opens the site's `/desktop/link` page with a code, and asks for its token
until the player approved there. The app sends that token as `Authorization: Bearer <token>` to `/session` and
`/session/sign-out`, which answer `401` with `signed_out` once it no longer works. The token opens nothing outside
`/desktop/v1`. [`desktop-sign-in`](../packages/modules/desktop-sign-in/README.md) has the rules.

With that token the app also sends replays: `POST /replays` takes one file as its body, with its name and the time it was
last changed in the query, and `GET /replays/{uploadId}` says where that upload stands. Both answer in one shape, and a
refused file is a `200` with its `rejection`. The app keeps a file while `canSendAgain` is true, and after a `503` or a
`429`. An account sends one file at a time.

The API's own procedures live in `apps/api/src/orpc`: `status`, the bot's `discord.*`, the visitor's `refresh.*` and
`views.player`, and `visits.*`. The refresh and view procedures call the request handlers in `apps/api/src`
(`player-refresh-request.ts`, `clan-refresh-request.ts`, `profile-view-request.ts`). Everything else comes from the
modules. A module contributes procedures through its module object:

```ts
export const clanModule = {
  name: 'clan' as const,
  dependsOn: [],
  migrations,
  routes: createClanProcedures,
} satisfies BrawltomeModule
```

`routes(runtime)` gets a `ModuleRuntime` (the shared `database` and the process's `logger`; modules don't see the
process env) and returns the module's oRPC procedures, keyed by name. Its type is an oRPC router over foundation's
`RequestContext`, so `satisfies BrawltomeModule` catches a procedure that expects more from the request than the API
gives modules. The procedures live in the module's `api/` folder and take their input and output schemas from
`@brawltome/contracts`.
`serve.ts` calls `createOrpcRouter(apiModules, runtime, apiProcedures)` once at startup, which puts each module's procedures under the
module's name: clan's `byId` is `clan.byId` at `/rpc/clan/byId`, and `GET /v1/clans/{id}` through the path in its
`.route()`. A module left out of `apiModules` is not served at all. `apiModules` is a const tuple and the name is a
literal (`'clan' as const`), so `OrpcRouter` (in `router.ts`) keeps every procedure's types for a typed client. Without
the literal the router type would accept any key.

A module that needs more from the process than `ModuleRuntime` has, such as a config value or a function the app wires
in, exports a runtime type of its own: `ModuleRuntime` plus one field named after the module. replays'
`ReplaysRuntime` has `replays`: its file and art buckets (null where the process has none), the operator accounts,
and whether replays are open. Its procedures take that type, and its module object says so with
`satisfies BrawltomeModule<ReplaysRuntime>`. discovery's `DiscoveryRuntime` adds `discovery.metrics`, where it counts
searches, null where nothing reads the counts. api-keys' `ApiKeysRuntime` adds `apiKeys`: `admitClient`, which counts a
request against its client's limit, and a reader for each part of the API that counts what is used. replays, player,
clan and statistics have public procedures that take a key, so `ReplaysRuntime` and `PlayerRuntime` are `ApiKeysRuntime`
plus a field of their own, and clan takes `ApiKeysRuntime` as it is. player's holds the places on the boards, which are ranking's, and the search, which is
discovery's. ranking depends on player, so player can't import it and gets both from the API process. statistics names
players and their tier through player, so it takes `PlayerRuntime` as it is.
`createOrpcRouter` takes the runtime type that its modules ask for,
so a runtime without one of their parts fails the build. The app names that type once, `ApiRuntime` in `modules.ts`,
as the intersection of its modules' runtime types. A list that never calls `routes`, such as `workerModules`, uses
`BrawltomeModule` without a type argument, which takes any module. A served list keeps its own type with
`as const satisfies`; annotating it as `BrawltomeModule[]` widens it, and `createOrpcRouter` then rejects it.

A module with settings exports a `read<Name>Config(env)`, such as ranking's `readRankingConfig`, which parses its own
keys with their defaults and bounds. A fact the app owns, such as an API's rate window, comes in as a second argument.
The app calls it once at startup and passes the result on, so a bad value stops the process before it serves or runs
anything.

Each module with queue jobs exports one `create<Name>Jobs(dependencies)`, such as clan's `createClanJobs`, which
builds all of the module's jobs from the dependencies it declares. The operations worker's `worker/job-list.ts`
fills them, for example by wrapping the Brawlhalla client so each request passes the running job's source admission,
and concatenates the lists.

Next to it, each such module exports its job contracts as one list, such as `clanJobContracts`.
`apps/api/src/job-contracts.ts` joins them into `jobContracts`. The API and the worker give those to the queue, so
its telemetry has a series for every kind, also in the API, which runs no jobs, and the queue knows which kinds
reserve admission. They also give the kinds to `createTelemetry`, which drops an operation metric whose `kind` is not
one of them. The worker refuses to start when the jobs it built and those kinds differ, or when no contract reserves
admission.

A module builds each procedure on one of two bases from `@brawltome/foundation`: `publicProcedure` for what anyone
may call, or `internalProcedure` for what only the site and the bot may call. The
API works out `isInternalCaller` once per request from the `x-internal-secret` header, compared in constant time
against `INTERNAL_API_SECRET`, so modules never see the secret. An internal procedure answers anyone else with
`FORBIDDEN` (403 over `/v1`), and `/openapi.json` marks it with the `internalSecret` header scheme. Opening an internal
read to the public is a separate decision. `status` is public, and the clan reads are internal, except the two in the public docs.

The endpoints in the public docs take a key, on one of two bases from `@brawltome/api-keys`.
`createKeyedOrInternalProcedure` is for data our own site and bot read too: the internal secret gets in without a key and
isn't counted, everybody else needs a key and is. So such an endpoint has no internal twin. `createKeyedProcedure` only
takes a key, for what belongs to the client itself, such as the files it sent. A module puts its endpoints in the docs
with a `publicApi` section, and an endpoint joins it by having the section's `name` as its tag.

The bot's own procedures (`discord.*`, in `apps/api/src/orpc/discord-bot.ts`) name the Discord user a refresh is
charged to, so they take `discordBotApiProcedure`: besides the internal secret, the caller must send
`x-discord-internal-secret`, which matches `DISCORD_INTERNAL_API_SECRET` and which only the bot has.

Don't pass `spec` to `.route()` on an internal procedure. oRPC merges route options shallowly, so a procedure's own
`spec` replaces the one that adds the `internalSecret` marker. The `FORBIDDEN` check still runs, but `/openapi.json`
would show the procedure as open.

# Modules

One folder per domain module, each a workspace package named `@brawltome/<name>`. How modules are loaded and migrated
is in [`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md).

## Layout

```text
<name>/
  index.ts        the one public surface, exports the <name>Module object
  README.md       what the module owns and what it needs from others
  domain/         types and rules, no database or HTTP code
  db/             queries and stores for the module's schema
  source/         clients and decoders for the outside APIs the module reads
  refresh/        refreshing on request: which parts are stale, join or reserve a refresh, fetch and store each part
  jobs/           background work the operations worker runs
  planners/       runs on each worker tick, to decide which jobs to queue or to write a small record itself
  api/            what the module offers the API process (the router calls this)
  migrations/     one file per migration, plus the module's migration list
  tests/          tests for the module
```

Not every module needs every folder. Leave out the ones it has no use for.

## Rules

- `index.ts` is the only thing other packages may import. If something is exported from there, treat it as an API.
- A module reads and writes only its own schema. To use another module's data, call that module's exports.
- `domain/` never imports anything else of its module, nor drizzle, postgres, bun or foundation, which hands out the
  database client. The architecture check enforces it for the modules in `pureDomainModules` of its
  policy, so a new module with a `domain/` goes on that list.
- `db/` is one flat folder until it has more than about 25 files. Then it gets a folder per topic, such as `db/names/`
  in [`player`](player/README.md). `clan`, `queue` and `ranking` are over that and still flat.
- `routes` gets the shared `ModuleRuntime`. A module that needs more from the process exports a runtime type of its
  own, `ModuleRuntime` plus one field named after the module, and its procedures take that type. See replays'
  `ReplaysRuntime`, which builds on api-keys' `ApiKeysRuntime` because its public procedures take a key. That is also
  how a module gets something from one that depends on it: see player's `PlayerRuntime`.
- Migrations live in the module that owns the table. When one needs another module's table to exist first, list that
  migration's identity in `requires`.
- Tests go in `tests/` or in `*.test.ts` files. They are the only place that may import
  `@brawltome/foundation/testing` or a module's `./testing`.

## Worked example

[`clan`](clan/README.md) is the first module on this layout. Copy its structure and its README when you rebuild
another one:

- `domain/` holds the rules, `db/` has the Drizzle tables and one file per use case, and `api/` has the oRPC procedures.
- `db/tables.ts` has every column of each table the code uses. Defaults, checks, indexes and triggers stay in the
  migrations. A table the code never touches can be left out, and a module whose queries are plain SQL, such as
  `replays`, has no tables file.
- `tests/tables.test.ts` runs the drift check and the table-coverage check. `expectTablesMatchDatabase` compares
  each modelled table's columns, types and nullability with the migrated database, and the coverage check fails when
  a table in the schema is neither modelled nor on the test's list of unmodelled tables.
- `index.ts` is the only public surface. It also gives the module its `routes`.

## Modules that aren't rebuilt yet

A module that hasn't been rebuilt keeps its old layout, arranged the way it grew.

- `request-admission` still has its old layout.
- `replays` has its rules in `domain/`, but keeps most of the files that query next to `index.ts`. What the public API's
  clients sent is on the new layout, in `db/clients/`.
- `match-insights` keeps its code in `src/`, and `analytics` keeps its rules in `visits/`.

## Adding a background job

Each job lives in the module it belongs to, in that module's `jobs/`. [`queue`](queue/README.md) has the steps.

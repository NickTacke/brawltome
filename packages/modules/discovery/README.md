# Discovery

Finds players and clans by name. It keeps a search index built from facts the player and clan modules publish, and
checks that index against them.

## What it owns

The `discovery` schema:

- `terms`: the search index, one row per searchable form of a name: the name, each `|` segment of it, earlier names,
  and the name from a word on. Clans only have their name
- `generations`: the builds of the index, players and clans apart, each with the source version it reached. Search
  only reads the active build of each
- `event_receipts`: the events already applied, so each one counts once
- `projection_effects`: one row per projection job whose changes landed, and when its events were acknowledged
- `reconciliation_runs` and `reconciliation_differences`: every finished check and what it found. Triggers refuse an
  update, delete or truncate of either

`player_generations`, `player_terms`, `player_event_receipts` and `player_projection_effects` are the player-only
tables from before clans were added, and `semantic_migration_runs` holds the checks made for the move off V2. No
code uses them, and a later migration can drop them.

It also owns the `player-discovery-projection`, `clan-discovery-projection` and `discovery-reconciliation` queue jobs.

## Layout

- `domain/model.ts`: the facts, events and results, and how a name becomes search terms. `reconciliation-terms.ts`
  compares the terms the facts should give with the stored ones. No database code
- `db/`: one file per use case, for example `search-players.ts`, `apply-events.ts` and `reconcile.ts`.
  `postgres-discovery.ts` binds them to a database
- `api/`: the search procedure and the runtime type it needs
- `jobs/`: the three jobs, their contracts and the backoff after a failed reconciliation
- `planners/`: when the jobs are enqueued
- `config.ts`: batch size, reconciliation interval and backoff, read from the environment

## Projection

1. When the player or clan source has events waiting, the planner enqueues that owner's projection job.
2. The job reads a batch of events (500 by default). Each event carries the current fact, or null when the player or
   clan should leave the index.
3. One transaction replaces the terms of every changed player or clan in the active generation. An event with a
   receipt is skipped, and a fact older than the generation's source version writes nothing.
4. After the commit the job acknowledges the events at their source. If only that step fails, the job is retried,
   and the receipts keep the events from being applied twice.

## Reconciliation

1. The planner enqueues a check for an owner that has had none in the last hour, the default interval. After a dead
   letter it waits 5 minutes, and twice as long after each further one, up to an hour.
2. The job reads every fact of that owner from one snapshot, players as a stream, and compares the terms they give
   with the stored ones, in the order of their ids.
3. If anything differs, it builds a new generation from the same source version, makes it the active one, deletes the
   old one and compares again. If they still differ, everything rolls back.
4. It saves the run with both hashes and the first 1,000 differences.

If the index is already newer than the snapshot, or the owner's facts changed before a repair could start, the job
reads a new one, up to three times in all.

## Locks

Projection and reconciliation take these in their transaction, in this order:

1. `discovery-effect:<operation id>`, then the check that the job still holds its lease. The queue takes the same
   lock when it claims one of these jobs
2. `discovery:player` or `discovery:clan`, so each owner has one writer at a time
3. the row of the active generation

## What it exposes

`index.ts` exports:

- `discoveryModule`: the module object (name, migrations and the `discovery.search` procedure at `GET /v1/search`),
  and `DiscoveryRuntime`, what that procedure needs from the API
- `createPostgresDiscovery`: search, projection, reconciliation and the checks the jobs and planner make. The API hands
  its search to player for the public player search. Only tests use its `rebuild*` functions, `applyPlayerEvents`,
  `playerProjectionEffectState` and `clanProjectionEffectState`
- `createDiscoveryJobs` for the operations worker's job list and `discoveryJobContracts` for the app's list of job
  kinds
- `createDiscoveryPlanner` and `readDiscoveryConfig`, for the operations worker
- the two projection jobs and the three contracts on their own, for the API's tests
- the types that go with these

A search needs at least two characters once the name is normalized, and returns up to 40 players and 5 clans.
A number also finds the player with that Brawlhalla id, and puts them first. When a search finds nothing, it runs once more without the guild
tag or the symbols in front of the name.

## What it depends on

- `queue`: the job definitions and contracts
- `contracts` and `foundation`: the search schemas and the database helpers

It doesn't import the player or clan module. The operations worker passes in their sources, which fill
`PlayerProjectionSource` and `ClanProjectionSource`.

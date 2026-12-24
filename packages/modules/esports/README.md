# Esports

Esports results for a player, taken from Brawltools: power rankings, tournament placements and the sets of each event.
The player page shows them in its esports section.

## What it owns

The `esports` schema, described in `db/tables.ts`:

- `players`: one row per player we asked Brawltools about. `link` is `linked` when Brawltools knows the account and
  `none` when it answered 404. It keeps the raw `{ earnings, pr }` of each mode, the legends played at events, and
  when the player was last checked and last refreshed with success
- `placements`: one row per player, mode (1 for 1v1, 2 for 2v2) and tournament, with the finish
- `event_sets`: the raw sets of one event for one player, kept so the shaping can change without asking again

## What it needs

- `queue`, to run its refresh jobs
- `player`, for the account an esports record belongs to
- `telemetry`, for the logger and so each Brawltools call counts as a source call

## Layout

- `api/`: the procedures the API serves. `read-player-esports.ts` answers the player page with the shaped profile,
  shown only when the link is trusted, and whether the stored data is due a refresh; `account-signals.ts` reads the
  account's names, top legends and region from the player module for the trust check
- `db/`: `tables.ts` and one file per read or write
- `domain/`: pure code, no I/O. `profile.ts` shapes the stored rows into the profile the player page shows,
  `run-order.ts` puts the sets of an event in the order they were played, `event-names.ts` and `result-labels.ts` give
  each result a short title and meta line, `importance.ts` scores how much a finish counts by placement, event tier
  and venue, `highlights.ts` picks the finishes whose sets are fetched first, `trust.ts` decides whether a Brawltools
  player really is the account it links to, `legend-keys.ts` turns a Brawltools legend name into the key of the site's
  art for it, `refresh-timing.ts` holds how long stored data stays fresh, and `freshness.ts` decides from a player's
  row whether it is due a refresh
- `jobs/`: the two queue jobs. `esports-refresh` asks Brawltools for one player's power rankings, placements and
  event legends, and the sets of a few events a visitor is likely to open first. `esports-sets-backfill` fetches the sets of
  the player's other events, skipping side modes and going on past an event that fails. A 429 pauses the
  `brawltools` source and defers the job. Every other error counts a failed refresh, so the read backs off for a
  day. A 5xx or a request that never got an answer then completes the job; anything else still fails it, so it
  shows up in the dead letters. An answer in the wrong shape goes there on the first attempt, with the code
  `source_contract_invalid`; when it is one event's sets, that event is logged and skipped instead
- `migrations/`: creates the schema and the tables
- `source/`: the Brawltools client and `response-schemas.ts`, the Zod schemas it checks every answer against. They
  cover the fields the jobs read and let every other field through. An answer that doesn't fit throws
  `BrawltoolsResponseError`, which names the endpoint and the field
- `tests/`: the table check, the client, the domain code, the jobs and the read, with a few saved public Brawltools
  responses. `fixtures/responses/` holds one answer per endpoint as Brawltools sent it

## Public surface

- `esportsModule`: the module object (name, migrations and routes). Its one procedure, `esports.byPlayerId`, serves
  `GET /v1/players/{id}/esports` to internal callers
- `createEsportsJobs`: the refresh and sets backfill jobs, built around the module's own Brawltools client, for the
  operations worker's job list. The player page read enqueues a refresh when the stored data is due one, and a
  refresh enqueues the backfill
- `esportsRefreshContract` and `esportsSetsBackfillContract`: the job contracts. `esportsJobContracts` lists both,
  for the app's list of job kinds
- `linkedTtlMs`, `noneTtlMs` and `failureBackoffMs`: how long stored data stays fresh, for whoever enqueues a refresh

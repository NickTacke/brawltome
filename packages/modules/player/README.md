# Player

Stores each player's ranked and career profile, the leaderboard observations and name evidence behind them, and runs
the player refresh jobs on the queue.

## What it owns

The `players` schema: ranked and career profiles, leaderboard observations, name verifications, profile views and the
player discovery facts. The migrations in `migrations/` own it.

## Public surface

Everything other packages may import is exported from `index.ts`. The module depends on `queue` for its jobs and
reservations, and on `contracts`, `foundation`, `game-data` and `telemetry`.

## Career legends

`career/legend-reference.ts` matches each legend in career data to our game data. The id and the name key both have to
match, otherwise the legend and its weapons are left out of the stored career until the game data has it.

## Refresh cohorts

A background player refresh names its cohort in the payload: `recently-viewed` from the freshness planner, or
`ranked-coverage` from the ranked coverage planner. The refresh contract lists both in `cohorts`, so the queue's
telemetry splits the kind's dead letters by cohort. A new cohort also goes in `operationCohort` in
`packages/telemetry`, or its series are dropped.

## Primary monitoring schedules

Each verified Primary player has a queue schedule that refreshes them once a day. The refresh contract sets
`satisfiedBySections` to ranked and stats, so a due window starts no run when a refresh of that player committed both
sections since the window came due. The window's occurrence points at that refresh instead.

## Refresh settled notification

When a player refresh succeeds or is dead-lettered, a trigger on `queue.operations` sends
`{ operationId, brawlhallaId, status }` on the `refresh_operations_player_refresh_settled` channel. The trigger lives in
the queue's migrations. This module owns the rest, in `refresh/refresh-settled.ts`:

- `playerRefreshSettledChannel` and the `PlayerRefreshSettled` type
- `createPlayerRefreshSettledListener(database)`, which listens on the client's one LISTEN connection and drops a
  payload that doesn't parse

The API uses it to tell an open profile page that its refresh settled.

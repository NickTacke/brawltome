# Player

Stores each player's ranked and career profile, the leaderboard observations and name evidence behind them, and runs
the player refresh jobs on the queue.

## What it owns

The `players` schema: ranked and career profiles, leaderboard observations, name verifications, profile views and the
player discovery facts. The migrations in `migrations/` own it.

## Public surface

Everything other packages may import is exported from `index.ts`. The module depends on `queue` for its jobs and
reservations, and on `contracts`, `foundation`, `game-data` and `telemetry`.

## Standing history

`players.standing_history` keeps every change of a standing the ladder scans and the deep crawl see, for 1v1, 2v2 teams
and solo 2v2. `db/ladder/leaderboard-ranked.ts` writes it in the same statement as the observation, so the two can't
disagree. The last row of a season is a player's final standing in it. Nothing is deleted: a row takes about 150 bytes
and there were 240,000 changes a day in the first week of season 43, so about 13 GB a year.

The profile's rating history joins these rows with `players.ranked_rating_history`, which gets a point when a profile is
refreshed. That one also has players with fewer than 10 games, who aren't on the ladder.

## Names from the ladders

Only the 1v1 ladder shows the name a player has now. A row on the 2v2 ladders can keep the one from when the team formed,
so `fillMissingLeaderboardNames` uses those for players we have no name for, and `applyLeaderboardNames`, which replaces
names, only gets 1v1 rows.

## Ladder days

`players.ladder_days` holds each ladder as it stood once a day: players, games and wins per rating step. A player's
observation row is overwritten once they play in the next season, so a finished season can only be counted from here.
`planners/ladder-day-recorder.ts` writes them at 13:00 UTC, an hour before seasons start.

To read a finished season, take the row dated on the day the next season started: it was written an hour before the
start, so it is the old season's last ladder. Skip the later rows that still carry the old season's number. A new season
is only noticed once enough game counts have fallen, and until then the rows count players of both seasons.

## Career legends

`domain/career-legend-reference.ts` matches each legend in career data to our game data. The id and the name key both
have to match, otherwise the legend and its weapons are left out of the stored career until the game data has it.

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

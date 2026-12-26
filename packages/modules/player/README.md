# Player

Stores each player's ranked and career profile, the leaderboard observations and name evidence behind them, and runs
the player refresh jobs on the queue.

## What it owns

The `players` schema: ranked and career profiles, leaderboard observations, name verifications, profile views and the
player discovery facts. The migrations in `migrations/` own it.

## Layout

- `domain/`: types and rules, no database code. `ranked-profile.ts` and `career-profile.ts` hold the profiles and how
  long they stay fresh, `canonical-name.ts` picks a player's name from what the sources say, and `season-starts.ts`
  finds when each season began.
- `db/`: the SQL, in a folder per topic:
  - `ranked/`: the ranked profile, stored and read
  - `career/`: the career profile, and the guild it names
  - `names/`: names from the ladders and from team names, checking them against V0, and finding a player by name
  - `ladder/`: the ladder standings, their history, the ladder days, and which season they belong to
  - `standings/`: where many players stand in each mode, and every ladder of one player in a season
  - `legends/`: legend games and picks over many players
  - `refresh-effects/`: deleting the effects of refreshes the queue no longer has
  - `discovery/`: the player facts and changes the search index reads
  - `background-refresh/`: what decides who is refreshed without being asked: profile views, how old each profile is,
    the players ranked coverage looks after, and when primary monitoring was last reconciled
- `source/`: decodes what Brawlhalla's API sends: a ranked answer, a career answer and a Steam search.
- `refresh/`: refreshing a player on request. `refresh-plan.ts` decides which sections are stale,
  `interactive-refresh.ts` joins a running refresh or reserves a new one, and `refresh-settled.ts` tells when it is
  over. `ranked-section.ts` and `career-section.ts` fetch one section and store it; the refresh job runs them.
- `jobs/`: the player refresh and the name verification, how they are reserved and queued, and the monitoring schedules.
- `planners/`: which players to refresh next, checking the names that wait for V0, the recorder of the ladder days, and
  the pruner of the refresh effects.
- `api/`: the oRPC procedures. `players.ts` has the public ones, `internal.ts` those only our site and bot may call, and
  `procedures.ts` puts the two together. `runtime.ts` says what the API process hands in, `reference.ts` holds the text
  for the docs. The other files read or map one answer each.
- `config.ts`: the planners' settings, read from the environment.

## Public surface

Everything other packages may import is exported from `index.ts`. The module depends on `queue` for its jobs and
reservations, on `api-keys` for its public endpoints, and on `contracts`, `foundation`, `game-data` and `telemetry`.
`@brawltome/player/testing` has what a test database needs: the modules in order, and rows to fill it with.

## Public endpoints

These are in the docs at `/docs`, and our own site calls the same ones. A caller needs a key, or our internal secret,
which isn't counted.

| Endpoint | Answers |
| --- | --- |
| `GET /v1/players/{id}` | One player with their standings, `PLAYER_NOT_FOUND` for an id we never saw |
| `GET /v1/players?ids=` | 1 to 100 players, in the order asked |
| `GET /v1/players/search?query=` | Up to 20 players by name, old name or id |
| `GET /v1/players/{id}/history` | One season of rating changes on every ladder of theirs |
| `GET /v1/ladders/{mode}` | How many players stand at each rating this season, by region or all together |

They only read what we store, so they never call Brawlhalla, refresh anybody or count a view. Within v1 a field is only
added, never removed or changed. The shapes are in `packages/contracts/src/players.ts`
and `ladder.ts`. A ladder is counted at most every 15 minutes (`db/ladder/read-ladder.ts`).

Board places come from `ranking` and the search from `discovery`. `ranking` depends on this module, so the API process
hands both in through `PlayerRuntime`. The boards are of the season running now, so a standing from an earlier season
gets no rank and no Valhallan from them.

## Standing history

`players.standing_history` keeps every change of a standing the ladder scans and the deep crawl see, for 1v1, 2v2 teams
and solo 2v2. `db/ladder/leaderboard-ranked.ts` writes it in the same statement as the observation, so the two can't
disagree. The last row of a season is a player's final standing in it. Nothing is deleted: a row takes about 150 bytes
and there were 240,000 changes a day in the first week of season 43, so about 13 GB a year.

The profile's rating history joins these rows with `players.ranked_rating_history`, which gets a point when a profile is
refreshed. That one also has players with fewer than 10 games, who aren't on the ladder. A refresh never says Valhallan,
so its point keeps the one the ladder gave that season. Seasons 40 to 42 came before that: migration `players/0028` marked
who ended them as Valhallan.

## Standings and history of a player

`createPlayerStandingsReader(database)` answers from what we store and never calls Brawlhalla:

- `standingsOf(ids)`: names, main legend and standings of many players in five queries. Each mode has the standing of the
  newest season we saw them play it in, and 2v2 all teams of that season. `domain/player-standing.ts` picks between the
  ladder and the last profile refresh, the same way in every mode.
- `historyOf({ brawlhallaId, season, since, mode })`: every ladder of a player in one season, with the last point before
  `since`. 1v1 also gets the refresh points from before its first ladder point and after its last.
- `currentSeason()`

A standing belongs to the season we saw it in, counted from when the ladder is back after a reset (`seasonAt`).

`playSessions` turns one 1v1 ladder of that history into sessions. It only counts changes that start at a ladder point,
because games before a refresh can have gone unseen.

`domain/player-names.ts` has the name and aliases of a player for these reads and for the discovery facts, so an answer
shows the name the search finds.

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

## Refresh effects

`players.interactive_refresh_effects` holds which sections of a refresh are stored, so a refresh that runs again, or is
replayed from a dead letter, doesn't store them twice. A row is needed as long as the queue has its operation: a
succeeded refresh for 30 days, a dead letter for good. `planners/refresh-effect-pruner.ts` goes round the table, looking
at 2,000 refreshes a minute, and deletes the rows whose operation is gone.

## Refresh settled notification

When a player refresh succeeds or is dead-lettered, a trigger on `queue.operations` sends
`{ operationId, brawlhallaId, status }` on the `refresh_operations_player_refresh_settled` channel. The trigger lives in
the queue's migrations. This module owns the rest, in `refresh/refresh-settled.ts`:

- `playerRefreshSettledChannel` and the `PlayerRefreshSettled` type
- `createPlayerRefreshSettledListener(database)`, which listens on the client's one LISTEN connection and drops a
  payload that doesn't parse

The API uses it to tell an open profile page that its refresh settled.

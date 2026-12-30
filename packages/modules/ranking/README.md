# Ranking

Collects the official leaderboards from the Brawlhalla V1 API, publishes them as immutable snapshots, and serves the
boards and each player's standing.

## What it owns

- The `rankings` schema: generations, snapshots and their rows, collection failures, deep crawl progress, and
  `leaderboard_effects`, one row per closed collection window, written only while the job holds its lease
- `rankings.hourly_games`: the games played on each region's 1v1 board per hour. The snapshots they are counted from
  are kept for a day, these rows for good. An hour isn't changed once written, so a scan that is published after a
  later one adds nothing
- Its queue jobs: the four leaderboard collections (`leaderboard-1v1`, `leaderboard-2v2`, `leaderboard-solo-2v2`,
  `leaderboard-3v3`), `leaderboard-deep-crawl` and `ranking-retention`. The payload types and their parse functions
  are in `jobs/leaderboard-payloads.ts` and `jobs/ranking-retention-contract.ts`. Each schedule type sits with the
  function that reconciles it, in `jobs/leaderboard-schedules.ts` and `jobs/retention-schedule.ts`

The V2 import left `legacy_archive`, `legacy_import_progress`, `legacy_import_sets` and `legacy_set_sources` behind. No
runtime code uses them, but the retention function `rankings.expire_v1_generations` still reads `legacy_import_sets`.

## Layout

- `domain/`: the types, the publication port and the leaderboard rules. No database or HTTP code
- `source/`: the client for the V1 leaderboards
- `retention.ts`: the retention bounds and the port the retention job deletes through
- `db/`: one file per use case, and the helpers they share. `postgres-ranking.ts` binds these to a database as `createPostgresRanking`:
  - reads: `leaderboard-page.ts`, `recent-activity.ts`, `recent-movers.ts`, `valhallan-evidence.ts` and
    `regional-boards.ts`
  - writes: `publish-generation.ts`, `collection-failures.ts` and `expire-generations.ts`
- `db/find-on-board.ts`, `db/player-board-ranks.ts`, `db/board-places.ts`, `db/day-climbers.ts`, `db/busiest-hours.ts`, `db/record-hourly-games.ts`,
  `db/leaderboard-effects.ts` and `db/deep-crawl-progress.ts` are called directly
- `api/`: the oRPC procedures, which put current player names on the boards
- `jobs/`: the queue jobs, their contracts and schedules
- `planners/`: `hourly-games-recorder.ts`, which counts each hour once it is over

The leaderboard page also gives each row's change since the oldest scan of the last 24 hours, or null when the board
has less than 20 hours of scans, the row wasn't listed then or its season started again since.

The leaderboard page, recent activity and recent movers each read in one repeatable-read transaction, so retention
can't delete a board halfway through a read.

## What it exposes

The main groups in `index.ts`:

- `rankingModule`: the module object (name, migrations and the oRPC procedures under `/players/{id}/ranked`,
  `/climbers`, `/busiest-hours` and `/leaderboards/...`)
- `readRankingConfig`, `createPostgresRanking` and `createRankingJobs`, for the operations worker, and
  `rankingJobContracts`, for the app's list of job kinds
- `fetchLeaderboardPage` and `createLeaderboardDeepCrawlProgress`, which the worker passes to those jobs
- `createHourlyGamesRecorder`, which the worker ticks
- `readPlayerBoardRanks` and `readValhallanEvidence`, for the desktop lobby in the API, and `readValhallanList`, everyone
  the newest boards list as Valhallan, for the desktop app
- `readBoardPlaces`, which the API hands to player for its public endpoints: the same places for many players at once,
  and where the boards list them as Valhallan. It takes each player's region, because a board also lists players of
  other regions
- the schedule types and their `reconcile...` and `disable...` functions, for the worker's planners
- `leaderboardDeepCrawlRegions` and the `LeaderboardDeepCrawlMode` type, for the worker's deep crawl schedules
- the `LeaderboardOperationKind`, `LeaderboardOperationPayload` and `RankingRetentionPayload` types, for the API's tests

`@brawltome/ranking/dead-letter-hooks` shows a dead letter's leaderboard effects in the dead-letter CLI.

## What it depends on

- `queue`: jobs, schedules and the lease fences
- `player`: player names, guilds and ranked profiles for the procedures, and the search for a current name
- `game-data`: the ranked regions and modes
- `contracts`, `foundation` and `telemetry`: the shared API types, database helpers and metrics

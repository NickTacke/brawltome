# Ranking

Collects the official leaderboards from the Brawlhalla V1 API, publishes each scan as a generation, and serves the
boards and each player's standing.

## What it owns

- The `rankings` schema: generations, snapshots and their rows, collection failures, deep crawl progress, and
  `leaderboard_effects`, the ranking side of a collection lease
- Its queue jobs: the four leaderboard collections (`leaderboard-1v1`, `leaderboard-2v2`, `leaderboard-solo-2v2`,
  `leaderboard-3v3`), `leaderboard-deep-crawl` and `ranking-retention`. The payload types and their parse functions
  are in `jobs/leaderboard-payloads.ts` and `jobs/ranking-retention-contract.ts`. Each schedule type sits with the
  function that reconciles it, in `jobs/leaderboard-schedules.ts` and `jobs/retention-schedule.ts`

## What it exposes

`index.ts` exports only what something outside the module uses. The main groups:

- `rankingModule`: the module object (name, migrations and the oRPC procedures under `/players/{id}/ranked`,
  `/players/{id}/board-ranks` and `/leaderboards/...`)
- `readRankingConfig`, `createPostgresRanking` and `createRankingJobs`, for the operations worker, and
  `rankingJobContracts`, for the app's list of job kinds
- the schedule types and their `reconcile...` and `disable...` functions, for the worker's planners
- `leaderboardDeepCrawlRegions` and the `LeaderboardDeepCrawlMode` type, for the worker's deep crawl schedules
- the `LeaderboardOperationKind`, `LeaderboardOperationPayload` and `RankingRetentionPayload` types, for the API's tests
- `@brawltome/ranking/dead-letter-hooks`, which shows a dead letter's leaderboard effects in the dead-letter CLI

## What it depends on

- `queue`: jobs, schedules and the lease fences
- `player`: player names and ranked profiles for the procedures
- `game-data`: the ranked regions and modes
- `contracts`, `foundation` and `telemetry`: the shared API types, database helpers and metrics

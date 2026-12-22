# Statistics

Collects a sample of ranked players and serves how often each legend is picked and won with this season.

## What it owns

- The `statistics` schema: the runs of the old collector (generations), the players picked per region and bracket
  (cohorts), what the Brawlhalla API answered for them (observations), and the publications built from a finished run.
  Triggers keep nearly all of it from being changed or deleted
- `statistics.season_picks`: what a player picked in a season, one row per player and season. Finished seasons stay
- Its queue jobs: collecting one player, publishing a finished run, and reading season picks. The payload types are in
  `jobs/statistics-job-contracts.ts` and `jobs/season-picks-contract.ts`

The old collector ran every six days, for up to 750 players of every region from platinum and as many from diamond and
up. It was stopped on 2026-12-22, when `season-picks` took over: the worker no longer calls `reconcileStatisticsCohort`,
so no run starts or goes on. Its jobs are still registered so the queued ones can finish. Its rows stay, because the
changes since last season are read from them.

## Season picks

The old runs took at most 750 players of a region, so they never saw all of diamond. The `season-picks` job does. Every
five minutes it reads the 1v1 season of 25 players from the V1 API, in this order:

1. Diamond players it hasn't seen this season
2. Platinum players it hasn't seen, from a fixed sample of about 4,000. They aren't shown anywhere: those who reach
   diamond next season can then be compared with this one
3. Players who failed before
4. Anybody whose picks are older than six days, also when they have dropped since

V1 drops out for everybody at once, mostly for less than a minute, and answers 404 or 500 meanwhile. So a failed read is
tried again for about a minute before it counts. The player then waits a day. After three such failures in a row, at a
rate limit or after four minutes, the run stops and the next one goes on.

A new season is only noticed some time after it started. Until then its first games come in under the old season: a read
with fewer games on any legend never replaces an older one, but players the old season didn't have are added to it. So a
reader has to leave out the rows of a season whose `observed_at` is after the next one started.

## The season's legends

`GET /legends/picks` doesn't wait for a publication. It takes the players who stand on the ladder from 2000 elo with at
least ten games, and reads the newest picks of each since the season started, from `season_picks`, an old run or a
profile refresh. It answers how many of them were seen next to how many the ladder holds. It starts at diamond because
last season's runs hardly reached platinum in the big regions, and platinum players pick other legends:

- **Picks**: the average player's share of games on the legend, so somebody who plays a lot doesn't count for more. The
  worldwide share weighs each region by its ladder, because some regions are collected far more fully than others. A
  region gets shares of its own from 400 players.
- **Changes**: that share last season and now, among the players seen in both, whatever their rating was then. Everybody
  of last season against everybody now would also show who got to diamond first. Last season comes from `season_picks`
  and the runs, because refreshes only keep a player's newest one. Changes are left out while fewer than 400 players
  were seen in both, and a region needs 400 for its own.
- **Win edge**: how much more the players of a legend win on it than over all their games. A plain win rate mostly says
  who plays the legend.
- **Margins**: a change or an edge smaller than its margin can be chance.

It answers no legends until 400 players were seen, and nothing at all before a season start was found.

## Layout

- `domain/`: the rules behind the season's legends
- `db/`: the read of the collected players, and the job effects
- `api/`: the oRPC procedures, and what they read
- `jobs/`: the queue jobs, their contracts and their reservations

The collector itself still has the old layout: `cohort.ts`, `publication.ts`, `legend-meta.ts`, `weapon-usage.ts` and
`source.ts` hold its rules, and `postgres.ts` its store.

## What it exposes

The main groups in `index.ts`:

- `statisticsModule`: the module object (name, migrations and the oRPC procedures)
- `createPostgresStatistics` and `createStatisticsJobs`, for the operations worker, and `statisticsJobContracts`, for
  the app's list of job kinds
- `createStatisticsReservations` and `reconcileStatisticsCohort`, which only tests use since the old collector stopped
- `reconcileSeasonPicksSchedule` and `seasonPicksIntervalMs`, for the worker's schedules
- `decodeRankedEvidence` and `decodeLifetimeEvidence`, for the API client that fetches a collected player

`@brawltome/statistics/dead-letter-hooks` shows a dead letter's effects in the dead-letter CLI.

## What it depends on

- `queue`: jobs and the lease fences
- `player`: season starts, the refreshed players, and who is on each ladder
- `game-data`: legends, weapons and the ranked regions
- `contracts` and `foundation`: the shared API types and database helpers

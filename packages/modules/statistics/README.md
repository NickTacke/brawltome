# Statistics

Collects a sample of ranked players and serves how often each legend is picked and won with this season.

## What it owns

- The `statistics` schema: the runs of the collector (generations), the players picked per region and bracket
  (cohorts), what the Brawlhalla API answered for them (observations), and the publications built from a finished run.
  Triggers keep nearly all of it from being changed or deleted
- Its queue jobs: collecting one player, and publishing a finished run. The payload types are in
  `jobs/statistics-job-contracts.ts`

A new run starts every six days and picks up to 750 players for every region, once from platinum and once from
diamond and up.

## The season's legends

`GET /legends/picks` doesn't wait for a publication. It reads every player seen since the season started, from a run or
from a profile refresh, whichever is newer, and answers for players from 2000 elo with at least ten games, next to how
many of them the ladder holds. It starts at diamond because last season's runs hardly reached platinum in the big
regions, and platinum players pick other legends:

- **Picks**: the average player's share of games on the legend, so somebody who plays a lot doesn't count for more. The
  worldwide share weighs each region by its ladder, because some regions are collected far more fully than others. A
  region gets shares of its own from 400 players.
- **Changes**: that share last season and now, among the players seen in both, whatever
  their rating was then. Everybody of last season against everybody
  now would also show who got to diamond first. Last season comes from its runs, because refreshes only keep a player's
  newest one. Changes are left out while fewer than 400 players were seen in both, and a region needs 400 for its own.
- **Win edge**: how much more the players of a legend win on it than over all their games. A plain win rate mostly says
  who plays the legend.
- **Margins**: a change or an edge smaller than its margin can be chance.

It answers no legends until 400 players were seen, and nothing at all before a season start was found.

`GET /legends/season` is the older answer, which compares everybody. It goes once the site no longer reads it.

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
- `createPostgresStatistics`, `createStatisticsJobs`, `createStatisticsReservations` and `reconcileStatisticsCohort`,
  for the operations worker, and `statisticsJobContracts`, for the app's list of job kinds
- `decodeRankedEvidence` and `decodeLifetimeEvidence`, for the API client that fetches a collected player

`@brawltome/statistics/dead-letter-hooks` shows a dead letter's effects in the dead-letter CLI.

## What it depends on

- `queue`: jobs and the lease fences
- `player`: season starts, the refreshed players and the size of each ladder
- `game-data`: legends, weapons and the ranked regions
- `contracts` and `foundation`: the shared API types and database helpers

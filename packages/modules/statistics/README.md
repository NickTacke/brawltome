# Statistics

Reads what ranked players pick, and serves how often each legend is picked and won with this season and who plays it
best.

## What it owns

- `statistics.season_picks`: what a player picked in a season, one row per player and season. Finished seasons stay
- The `season-picks` queue job that fills it
- The other tables of the `statistics` schema, all from the old collector: its runs (generations), the players picked
  per region and bracket (cohorts), what the Brawlhalla API answered for them (observations), and the publications
  built from a finished run. Nothing writes them anymore, and triggers keep nearly all of it from being changed or
  deleted

The old collector ran every six days, for up to 750 players of every region from platinum and as many from diamond and
up. It was stopped on 2026-12-22, when `season-picks` took over, and its code is gone. Its rows have to stay: they are
the only record of Season 42, and the changes since last season are read from its observations.

The queue keeps the collector's operations too, because those tables point at them. The dead-letter CLI still lists the
failed ones, but don't replay them: no job runs their kinds anymore, so a replay fails again.

## Season picks

The old runs took at most 750 players of a region, so they never saw all of diamond. The `season-picks` job reads
everybody from 1800 elo with at least ten games. Every five minutes it reads the 1v1 season of up to 120 players from
the V1 API, in this order:

1. Diamond players it hasn't seen this season, and then the rest from 1800
2. Players who failed before
3. Players who have played since their last read, or whose picks are older than six days, longest ago first

Somebody who has played is read again after an hour, everybody else after a day at the soonest. The ladder scans say
who has played: within 15 minutes for the first 1,000 of a region, about an hour for the others. With 16,000 players
from 1800 in December 2026 that is about 14,300 reads a day. The job can do 34,560, and with more to read the picks get
older evenly.

A legend's rating is almost never above the player's own, so with everybody from 1800 a legend's best players with at
least ten games are complete down to 1800. Somebody who drops below 1800 is read once more a day later, and after that
every six days: those who reach diamond next season can then be compared with this one.

While all jobs together made more than 1,500 calls to V1 in the last five minutes, a run reads nobody.

V1 drops out for everybody at once, mostly for less than a minute, and answers 404 or 500 meanwhile. So a failed read is
tried again for about a minute before it counts. The player then waits a day. After three such failures in a row, at a
rate limit or after four minutes, the run stops and the next one goes on.

A row keeps each legend's rating and peak rating too, for the legend boards below. Rows from before 2026-12-23 don't
have them. Players from 1800 up with such a row are read again.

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

## Legend boards

`GET /v1/legends/{legend}/players` has the players with the highest Elo on a legend this season, from 1800 Elo and ten
games on it, 50 to a page. V1 leaves out some of a player's legends with fewer games, but in December 2026 none of the
477 with ten or more that we could check. The endpoint is in the docs at `/docs`, and our own site calls the same one: a caller needs a key, or
our internal secret, which isn't counted. Within v1 a field is only added, never removed or changed. The shape is in
`packages/contracts/src/legend-players.ts`.

A player counts by the newest look we had at them, from `season_picks` or from a profile refresh, which is often newer
for players whose profile somebody opened. Their own 1v1 rating comes from the same look, so the two in a row belong
together, and the main legend is the one they played most in it. Their name and tier are what the player module knows
now, and Valhallan comes from the boards of
`ranking`, which the API process hands in through `PlayerRuntime`.

The boards of all legends are read together, at most every five minutes, which is how often the job stores new looks.

`GET /v1/players/{id}/legend-places` turns it around: where one player stands on the boards of their legends, in their
region and over all. It reads the same boards, so its places are always the ones the boards show. It is public too, and
our player page uses it.

`GET /v1/legends/{legend}/players/find` is the search on our own leaderboard, by name, place or Elo. It isn't public.

## Layout

- `domain/`: the rules behind the season's legends
- `db/`: the picks the job stores, and the read of what the old collector stored
- `api/`: the oRPC procedures, and what they read. `legend-players.ts` and `player-legend-places.ts` have the
  public ones, and `reference.ts` their text for the docs
- `jobs/`: the `season-picks` job, its contract and its schedule
- `source.ts`: checks a player's answer from the V1 API

## What it exposes

The main groups in `index.ts`:

- `statisticsModule`: the module object (name, migrations and the oRPC procedures)
- `createStatisticsJobs`, for the operations worker, and `statisticsJobContracts`, for the app's list of job kinds
- `reconcileSeasonPicksSchedule` and `seasonPicksIntervalMs`, for the worker's schedules

## What it depends on

- `queue`: the job and its schedule
- `api-keys`: the public endpoint takes a key
- `player`: season starts, the refreshed players, who is on each ladder, and who a player is
- `game-data`: legends, weapons and the ranked regions
- `contracts` and `foundation`: the shared API types and database helpers

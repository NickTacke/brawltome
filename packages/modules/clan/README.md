# Clan

Stores each clan's profile and roster, and serves them to the website, the bot and the public API. This is the first module on the
new layout, so it is the example to copy for the others.

## What it owns

The `clans` schema. The tables are described in `db/tables.ts`:

- `clans`: one row per known clan
- `profiles`: name, xp, notice, tags, Discord invite and the rest of a clan's profile
- `profile_state`: when the profile was last checked and last succeeded, and where the data came from
- `members`: the roster, one row per player (a player is in at most one clan)
- `roster_state`: the same check and success times, for the roster
- `refresh_effects`: the clan side of a refresh lease, so a publish can check the lease in its own transaction
- `discovery_state`: one row with the source version
- `discovery_outbox`: one event per changed clan, for the discovery projection
- `weekly_snapshot_runs`: one row per week the weekly snapshot job has started, and how far it got
- `weekly_snapshots`: each clan's guild points at the start of each week
- `ratings`: what each clan's members on this season's 1v1 ladder add up to: average rating, how many hold each rank, and
  the best player
- `leaderboard_ranks`: the game's own weekly guild ranking, the top 2,000 as last read on each day, each with its rank
  of the week before

`db/tables.ts` has every column of each table the code uses, because `tests/tables.test.ts` compares each column
with the database. The migrations in `migrations/` own the defaults, checks, indexes and triggers.

The V2 import left `legacy_archive`, `legacy_import_progress`, `legacy_import_ledger`, `legacy_import_rejections` and
`import_conflicts` behind. They still exist but aren't modelled. They can be dropped in a later migration.

## Layout

- `domain/`: types and rules (parsing the source, provenance, publication results). No database code.
- `db/`: `tables.ts` and one file per use case, for example `get-clan-profile.ts` and `publish-roster.ts`.
  `postgres-clans.ts` binds them to a database.
- `api/`: `procedures.ts` holds the oRPC procedures. `read-clan-profile.ts`, `read-player-clan-membership.ts` and
  `find-guilds.ts` call the `db/` use cases with the database and turn the result into the shape they answer.
  `clan-profile-contract.ts` does that mapping for a clan, so the API's refresh can map a clan it has already read.
  `guilds.ts` holds the public procedures, `map-guild.ts` their shape, `input-rules.ts` what they say about a wrong
  input and `reference.ts` their part of the docs.
- `jobs/`: `clan-jobs.ts` builds the module's jobs for the operations worker. `refresh-clan.ts` fetches a section from
  the source and publishes it. `clan-refresh-job.ts` is the queue job that runs it, section by section.
  `clan-refresh-reservation.ts` reserves and activates the queue operation. `clan-weekly-snapshot-job.ts` is the
  weekly snapshot job, `clan-weekly-snapshot-contract.ts` its kind and empty payload, and
  `clan-weekly-snapshot-schedule.ts` its schedule type and the function that keeps it. `weekly-snapshot-fetch.ts`
  fetches one guild with its retries, and `weekly-snapshot-failure.ts` decides what a failed attempt does.
  `clan-leaderboard-job.ts` and `clan-leaderboard-refresh-job.ts` are the two leaderboard jobs, with their kinds in
  `clan-leaderboard-contracts.ts` and their schedules in `clan-leaderboard-schedules.ts`. `rate-clans.ts` is the
  rating step of the refresh job.
- `refresh/`: `refresh-plan.ts` decides which sections are stale (older than an hour) and builds the dedupe key.
  `interactive-refresh.ts` decides what a refresh request does: wait on the refresh with the same key, or reserve,
  admit and activate a new one.
- `tests/`: domain, table, refresh, discovery source and read-during-refresh tests.

## Public surface

Everything other packages may import is exported from `index.ts`, and only what something outside the module uses:

- `clanModule`: the module object (name, migrations and the oRPC procedures)
- `toClanProfileContract`: turns a stored clan into its public shape, for the API's clan refresh
- `createPostgresClans` and the `ClanQueries` type: the old closure, for the refresh paths until the queue is replaced
- `createPostgresClanDiscoverySource`, for the operations worker
- `createClanJobs`: the clan refresh, weekly snapshot and leaderboard jobs, for the operations worker's job list, and
  `clanJobContracts`, their contracts, for the app's list of job kinds
- `createPostgresWeeklySnapshots`, `reconcileClanWeeklySnapshotSchedule` and the `CreateClanWeeklySnapshotSchedule`
  type, for the operations worker, and `clanWeeklySnapshotContract`, for the API's contract tests
- `reconcileClanLeaderboardSchedule`, `reconcileClanLeaderboardRefreshSchedule` and the
  `CreateClanLeaderboardSchedule` type, for the operations worker, and the two contracts, for the API's contract tests
- `createClanRefreshReservations`, for the API's clan refresh, and `reserveClanRefresh`, for the API's queue tests
- `planClanRefresh` and `requestInteractiveClanRefresh`, for the API's clan refresh. The API passes in how to verify and
  charge the requester, since this module doesn't use request admission
- the `ClanProvenance` type, for the API's test fixtures

## Depends on

- `api-keys`: the public procedures count each request against the key that made it
- `queue`: its jobs run there, and a publish checks its lease there

## oRPC procedures

| Procedure                   | HTTP                                      | Returns                                                |
| --------------------------- | ----------------------------------------- | ------------------------------------------------------ |
| `clan.byId`                 | `GET /v1/clans/{id}`                      | the clan profile, or null if never fetched             |
| `clan.membershipByPlayerId` | `GET /v1/players/{id}/clan`               | the player's clan, its tier and weekly rank, or null   |
| `clan.findOnBoard`          | `GET /v1/clans/board/find?order=o&text=t` | up to 7 guilds of the leaderboard, by place or name    |
| `clan.guild`                | `GET /v1/guilds/{id}`                     | a guild with its places and members, for anyone's key  |
| `clan.guilds`               | `GET /v1/guilds?order=o&page=n&perPage=p` | up to 100 guilds of the leaderboard, for anyone's key  |

All are also served at `/rpc/clan/*`. The first three use `internalProcedure` from `@brawltome/foundation`, so they
need the internal secret. `clan.guild` and `clan.guilds` are in the [public
docs](https://api.brawltome.app/docs/reference/guilds): they take a key, or the internal secret without one. They read
the same rows as `clan.findOnBoard`, so a guild has the same place on both, and they never fetch or refresh anything.
The site reads its guild pages and rankings from them.

`clan.guilds` ranks by `thisWeek`, `lastWeek`, `allTime`, `xp` or `averageElo`. Last week shows the newest `leaderboard_ranks` as they
are, with the game's gaps and ties. All-time ranks every stored clan that has guild points, xp all of them, and average
elo those with at least 10 members on this season's ladder. A clan whose profile was never fetched has no name yet, so
it is left out. The points of last week always belong to the week the board ranks. Each guild gets them once the weekly
snapshot has counted it, so on Wednesday they fill in from the top while the count runs.

A guild's lifetime xp is the stored `clan_lifetime_xp`, which is the source's `xp` plus `legacy_xp`. Its rank of last
week, and the `weekRank` of `clan.membershipByPlayerId`, is the game's own from the newest `leaderboard_ranks`, null
for a clan outside its top 2,000. A clan's `tier` follows from its current xp (`domain/clan-tier.ts`).

## Refresh

The API serves the clan refresh, not this module: `refresh.clan` for site visitors and `discord.refreshClan` for the
Discord bot, both in `apps/api/src/orpc`. The refresh runs on the queue as the `clan-refresh` job from
`jobs/clan-refresh-job.ts`.

1. The API reads the clan and asks `planClanRefresh` for its stale sections. `requestInteractiveClanRefresh` waits on
   a refresh with the same key, or verifies the caller, reserves a new one, charges the caller and activates it.
   When the request dies in between, the operations worker's `interactive-admissions` planner activates the
   reservation if the caller was charged for it, and rejects it if not.
2. The operations worker leases the operation. `prepareRefreshEffect` records the lease in `refresh_effects`.
3. `processRefreshClanSection` calls the source and publishes the section. If the lease was lost, the publish is
   fenced and writes nothing. If the fetch fails, the stored section stays and only the check is recorded. A
   retryable failure is also thrown back to the worker, which retries it.
4. Triggers write the change to `discovery_outbox`, and the worker delivers it through
   `createPostgresClanDiscoverySource`.

## Leaderboard

Two jobs keep the guilds at the top of the game's weekly ranking stored, whether or not anyone looks them up here:

- `clan-leaderboard` reads the first 200 pages of V1's guild leaderboard every three hours, which is 2,000 guilds. It
  saves their ranks in `leaderboard_ranks` under the UTC day, over what an earlier run saved that day, and adds the
  guilds it didn't know. Ranks have gaps and ties, as the game sends them. Only a complete board is saved. If a page
  still fails after 2, 10 and 20 s, or the pages take over 10 minutes, the last board stands until the next run. With no
  board for a whole day the run fails instead, so the dead-letter alert goes off. The game sets the ranks once a week
  and they stay put until the next. The last page is read before the others too, and a board on which it changed isn't
  saved, since the week turned over halfway. A guild's `previous_rank` comes from the newest of the 8 days before on
  which most ranks differ: the last board of the week before. It is null for a guild that wasn't on that board, and for
  all of them when that board is missing or older. After an outage of nearly a week it can be from two weeks back
- `clan-leaderboard-refresh` runs every five minutes and refreshes up to 200 guilds whose profile is older than 3 hours
  or whose roster is older than a day, the longest unchecked first. It covers the newest board and the top 500 of all time
  by points and by lifetime xp, since a big guild can be too quiet for the weekly ranking. In what is left of the 200 it
  takes the profiles of all other guilds once a day, so one that starts playing shows up in this week. A quiet guild that
  hasn't answered for 8 days is left to the weekly snapshot. From Wednesday to Thursday at 09:00 UTC, while points stand
  still, it leaves the time to the weekly snapshot: ranked profiles only every 12 hours and no quiet ones. The job publishes the way a refresh
  does. A section that was just checked rests for an hour, also when the check failed. Three guilds in a row with no
  answer at all end the run, since V1 is down then. A run of four and a half minutes starts no new guild. V1's cache keeps
  an error for about 10 s and gives it to every guild asked for on the same page, so one guild that is gone fails the
  healthy ones after it. So the run asks a page nothing for 12 s after a failed call, and then asks for that guild once
  more. A section that hasn't answered for two days rests for a day, and one of a guild we have known for
  less than that for four hours

After its refreshes, every `clan-leaderboard-refresh` run also rates the 1,500 stored clans rated longest ago, so each
clan's `ratings` row is about half an hour old at most. That step reads our own data only and goes on when V1 is down.
The members' ratings come in through `readMemberRatings`, which the worker binds to the player module. A new season
starts everybody over: until it is noticed the numbers mix both seasons, and then few members are rated for a while.

A rate limit ends either run too, and pauses V1 for every caller as any 429 does. An outage pauses nothing.

## Weekly snapshot

The `clan-weekly-snapshot` job runs once a week in the maintenance work class. It fetches every stored clan's guild
stats from V1 with a pause between calls, first the clans on the newest `leaderboard_ranks` by rank, also those whose
profile was never fetched, then the others with a profile by id. It does two things with each answer:

1. publishes the profile the same way a refresh does, so guild points and lifetime xp stay fresh for every clan
2. saves the clan's guild points in `weekly_snapshots`, under the Thursday of the week they open, with the rank V1
   sent alongside them so the Last week rank can be checked against the game's

The game's guild week starts on Thursday at 09:00 UTC, and for the 24 hours before that nobody earns guild points. This
was measured on 23 and 24 December 2026: 2,188 guilds read during that day, most of them twice, and none had changed. So
the job comes due on Wednesday at 10:30 UTC. It takes about eleven hours and finishes before the new week. Counts before
30 December 2026 ran on Thursday and hold some points of the week they open.

Both writes carry `trigger: 'weekly-snapshot'` in their provenance, so they can be told apart from a refresh. They
share one transaction, and that transaction first checks the operation's lease with
the queue's `acquire_active_lease` fence. Marking or clearing an outage and finishing the week check it the same way. A
worker whose lease ran out while it waited on V1 writes nothing, so it can't overwrite the worker that took over.

A clan with a row in `weekly_snapshots` is not asked again that week, so a yield, a failed attempt or a lost lease carries
on with the rest. That also takes in the guilds of a new board while the count runs. The job yields its slot after 100 clans, or after 20 s unless clans are failing in a row. One
failed call makes V1 answer 404 or 500 for every clan for the next 10 to 20 seconds. So a 404 counts as a failed
call, and a failed call is retried in place after 2, 10 and 20 s. A clan that still fails, or whose stats don't parse,
is skipped for that week: its row has no points, and it gets a failed profile check, as a refresh records one. Once a later clan answers, a
failed clan is asked for once more before it is skipped. Clans failing at the end of a slice are fetched again by the
next one. Text holding U+0000, which Postgres can't store, is saved without it.

When five clans in a row fail every retry, V1 is taken to be down: the run defers without spending an attempt and
picks up at the first of them. It doesn't pause V1, since that would hold every other caller. The run row notes when
that started in `source_down_since`, and a clan that answers clears it. After 6 hours each defer also skips the first
of the failing clans, so five broken clans in a row cost the week 6 hours, and an outage that lasts longer loses one
clan per defer. A 429 or a source admission limit also defers. A failure of admission
itself is a database error, so it takes the normal retries. Once every clan is done the week gets a `completed_at`.

A week stops once the next weekly window is due, even if it never finished, and so does a dead letter of it replayed
after that, since a replay keeps its window. The points V1 sends by then belong to the next week, so saving them
under this one would leave Last week near zero. The job finishes the operation without fetching and leaves the week
without a `completed_at`, so the week after it has no figures.

`week_ending` in `leaderboard_ranks` is the Thursday on which the week a board ranks ends. A board read on Wednesday ranks
the week that ends the next day once most of its ranks differ from the board before it.

Last week is a clan's points in the snapshot of that Thursday minus those of the week seven days before, which must have
completed. A clan whose points went down gets no figure, since that isn't a week of earned points, and neither does one
counted once the next week has started, on Thursday at 09:00 UTC, whose points hold some of that week.
`clan.guild` and `clan.guilds` serve it as the points of `lastWeek`.

This week is a clan's stored points minus its snapshot of the Thursday on which the running week started. It needs a
snapshot from before that Thursday at 09:00 UTC and a profile read after it, and is null without them, so a clan found
during the week has none until the next. The ranking has the clans that earned something. It keeps the final standings
through the pause on Wednesday and starts empty on Thursday at 09:00 UTC.

# Replays

Takes replay files, has the replay worker play them with bh-native, and keeps what came out: matches for BrawlTome's
own pages, and parses for whoever has an API key. Also plans and keeps the legend and map art the match page draws.

"The replay API" below is this module's part of the public API: the procedures in `api/replays.ts`, and what their
clients sent in `db/clients/`.

## What it owns

The `replays` schema, made by `migrations/`. The main tables:

- `replay_files`: one row per file, by digest (`sha256:<hex>`). The bytes are in the object store, and this row is
  the lock that keeps them in step: whoever deletes the bytes holds it, and so does whoever revives the file.
  `is_private` says the sites that sent it keep it off BrawlTome. Its match is stored and drawn like any other, but
  hidden while nobody uploaded it here: no list, record, page or download has it (`match-visibility.ts`). A custom room
  nobody uploaded here is hidden whatever those sites say. Whatever shows a match to a visitor reads it with
  `findShownMatchRow` or leaves out `isHidden`.
- `uploads`: a BrawlTome player's upload of a file. One refused because the worker didn't play its patch, or failed
  itself, or because its match was private, is queued again when the player sends the file again, and counts as sent
  then. Any other refusal stays. `by_app` says the Windows app sent it by itself.
- `jobs`: one active job per file. `parse` for a site upload, `extract` for a replay API parse, `reparse` for a match on
  a new bh-native build. The worker claims them in that order. Of the re-parses, a match somebody uploaded goes first,
  also one of the newest patch before an older patch's that nobody uploaded. Then those of older patches go before the
  newest patch's, as the worker plays older patches on a process of their own, which keeps playing that way while the
  others take the newest patch's. Within that, the newest by `listed_at` goes first. The re-parses of patches it has
  replays waiting for stay back. A claim ranks every queued re-parse, which takes about 0.3 seconds with 300,000 of them
  and 0.05 with 10,000. No index helps, as the order comes from the matches. A claim with an upload or a replay API
  parse waiting doesn't look at them.
- `matches`, `match_players`, `match_uploads`: a parsed file somebody uploaded, or one the replay API sent, which has no
  upload.
  A match also keeps what the match lists show and filter on, so a list never reads the object store: its queue
  (`list_queue`, counted from its players), each player's hardest string (`match_players.best_string`), when it was
  played and the time it is listed by. `match_players.skin_id` is the skin a player wore, by the game's id, and
  `match_players.starting_stocks` the stocks they started with, which a custom room can set per player. The match
  answers have it, and `readLastSkins` says which one each player wore last on a legend, for the site's pictures.
  A match nobody uploaded gives up its line, timeline and art at `kept_until`: 30 days after it was stored or its data
  was read, 90 days after somebody played it back (`match-expiry.ts`). A new bh-native build reading it again doesn't
  count, unless a partner or an upload waits on that parse. Its result, stats, best strings and insights stay, the
  insights (`insights_key`) until their shape changes. Whoever opens it again has its file parsed again
  (`reviveMatch`), while the file is kept. An uploaded match keeps everything, and so does one
  BrawlTome uses on its own pages, like the match in the docs (`keepMatch`).
- `worker_reports`: the patches the worker plays, those it loads from its library included. A patch's replay files are
  kept while it is reported (`file-cleanup.ts`).
- `builds`, `build_rereads`: the bh-native builds the worker reported, and which matches an operator wants a new one to
  read again (`build-rereads.ts`).
- `patch_releases`: when each patch came out.
- `extracts`: a file the replay API waits on, until it is parsed, or for 7 days when that failed. A custom room parsed
  before those became matches too has its line here, for 7 days after the replay API last asked for it. Sent again
  meanwhile, it is not parsed again, so it has no art until that row is gone.
- `art_jobs`, `art_files`, `map_files`, `set_indexes`: the art the match page draws. A patch's set index names its
  pre-drawn sets, and its match jobs are drawn from them only while it is switched on. The newest patch the worker
  plays is drawn ahead by itself, once (`queueNewestPredraw`), and its index starts on if every other patch's index in
  the same set format is on. The first index in a new set format starts off until an operator has looked at it
  (`switchSets`); a redraw in the same format keeps the switch. A patch that already had a predraw needs the next one
  queued by hand: after one that failed, for a new set format, or when its game files changed under the same number.
  Switched off, new art is drawn per match as before, jobs already running finish as they started, and stored art
  stays. A match names the map file of its patch and map (`mapFileUrl`), so its page can draw the level before the
  match's own art is there.

A match's art is stored in two parts. Files other matches can share (sheets, map files, sets and the objects' art
groups) are single objects in the art bucket, listed in `art_files`. What only that match draws with (its manifest, the
art groups cut down for it and its animation packs, about 40 files) is one object, an art pack
(`domain/art/art-pack.ts`), so a match costs one write and can be deleted on its own. `matches.art_manifest_key` names
the pack, or the manifest of art drawn before packs. `createMatchArt` (`match-art.ts`) reads files out of packs for the
api's `/match-art` route, and `artAddressesOf` gives the addresses for both kinds.

A job doesn't know who asked for it. When it finishes, the file becomes a match if an upload or the replay API waits on
it. Anyone signed in may upload any match, as players have more than one account. Only a file the replay API keeps
private takes one of its players, or an operator: any other upload of it is refused with `not-your-match`
(`ownership.ts`).

A visitor's own matches are those their linked player is in, and those they uploaded without them (`your-matches.ts`).
The record only counts the first, and `others` says how many the second are. What an operator uploads isn't their own.

A replay from before patch 10.09 names its players without their ids, so nothing tells who played in it. Any upload of
one becomes a match, but it is in no player's list and not in the recent matches, and its players have no link to a
profile. Besides its own page, only the account that uploaded it finds it, in its list of older replays
(`older-matches.ts`). An account without any isn't told of that list.

A bot has no id either, in a replay of any patch. A match with one is in its other players' lists, but not in the recent
matches.

A visitor's own matches, the recent ones and their older replays can be searched: each word has to be in a player's
name, a legend's or the map's, as the list shows them (`match-search.ts`). For their own matches the first page also
counts everything the search found. No index helps a search, and each word adds to it: over 200,000 matches one word
takes about 0.2 seconds, and six that find nothing 0.6. Add an index before there are many more.

A replay doesn't say when it was played, but the game writes the file as the match ends, so an upload carries the time
its file was last changed. `matches.played_at` is the earliest its uploads say, because a copy only ever has a later
one, and null when none can be right: a time from before the match's patch was out, from after the next one was, or
from after the match was read doesn't count. The lists go by `matches.listed_at`. That is `played_at`, or without one
the end of the patch's period, or when the match was read if that came first (`match-times.ts`).

A replay the replay API was sent carries no such time. Most come in as their match ends, so the lists and the match's
own answer also say when one arrived, apart from `played_at` (`match-arrivals.ts`). They don't for a match somebody
uploaded, one that came in after its patch had ended, or two of the same player that came in closer together than the
later one took to play: those were likely sent in one go, maybe days later. An old replay that came in without another
match of its players can't be told apart, and counts as played that day.

`patch_releases` says when a patch came out, as the first and last day it can have been. The past ones, from 8.00 on,
are exact and came from https://brawlhalla.wiki.gg/wiki/Patches with the migration. A new one gets its days from its
patch notes on Brawlhalla's own news feed (`source/brawlhalla-news.ts`), which come up to five days before the release.
The worker's claims start that, at most once an hour, and every match's time is then settled again
(`patch-release-upkeep.ts`). A patch between two known ones is bounded by them. If the feed fails, or the
worker plays a patch it names no day for, that is logged as an error, and the patch's matches still never count as
newer than the worker's first report of a later one. A number that can't be the next patch, such as a console's own
version or a price, is left out.

The best strings are worked out with the insights, right after a match is stored. `best_string_timeline_key` names the
line they came from, so a match where it isn't the current `timeline_key` still needs them; until then the lists show
the ones from the parse before. The worker's claims start the upkeep that fills these in, five a minute and next to the
claim (`match-list-upkeep.ts`). A match that fails is tried again every hour. A `best_string` that is null was never
worked out; json's own `null` is a player who landed none. They aren't worked out again for a new `INSIGHTS_VERSION`: if
it reads punishes differently, empty `best_string_timeline_key` and `best_string_tried_at` in a migration.

A match a player uploaded has its art queued as it is stored. One the replay API brought in waits for the first
visitor who opens it or the first client that asks for its art, since most of them are never watched. Sending a file
again queues no new export. A match whose art was queued once is drawn again on each new art format, like every
uploaded match, and on a new parser build that changes what its art is drawn from (see "A new bh-native build"). The
match stored last is drawn first, with those only public keys asked for after the rest, and every ten minutes the job
that has waited longest gets its turn instead, so none is passed by for good.

An art job gets three tries. After a `worker-error` it waits a minute, then 45, so a storage or network problem of some
minutes can't use them all up. A line the bucket doesn't give counts as one. Any other failure is for good at once.

## The replay API

Takes a replay from whoever has an API key and gives back the parsed match. A ranked or unranked game sent here
becomes a public BrawlTome match with no uploader, unless its sender keeps it private. A custom room becomes a match too,
so it has art, but it shows only once somebody uploads it on BrawlTome. Unranked is every game that is neither ranked
nor custom, so free for all too. Everyone's match list leaves unranked out unless it is asked for. The sites read the
reference at <https://api.brawltome.app/docs>: its section text is `api/reference.ts`, the rest comes from the
procedures, `replayDataSchema`, `replayTimelineSchema` and `replayArtSchema`.

Who sent which file, and how many they may send, is in three tables:

- `client_limits`: the daily limit of a client with one of its own (`daily_parse_limit`), and whether it is public
  (`is_public`). A client without a row is an account, which is public with `DEFAULT_PUBLIC_DAILY_PARSE_LIMIT`. Public
  clients also share daily totals (`PUBLIC_DAILY_PARSE_TOTAL` and `PUBLIC_DAILY_ART_TOTAL` in
  `domain/client-limits.ts`), and their parses and art wait behind those of the invited sites.
- `client_daily_files`: how many files a client sent each UTC day, for its account page. A client keeps its last 30 days, and
  older ones go when it sends the next file. The daily limit is checked against `client_parses`.
- `client_parses`: one row per file a client sent, by digest. A file sent again is the same parse, with `requested_at` moved
  up. Where a parse stands is never copied here: `readExtract` answers by digest. `visibility` is whether this client
  lets BrawlTome show the match. A file sent again without one keeps what it had, so a plain re-upload never publishes
  a private replay. The file itself is private only while every client that sent it says so (`db/clients/visibility.ts`),
  which sets `replay_files.is_private` in the same transaction.

They were in a schema of their own, `replay_api`. Only views are left there, for the release before `replays/0017` and a
rollback to it, and a later migration drops them.

Deleting an account deletes its client in `api-keys`, and its limits and parses here with it. Its files stay, and so
does whether BrawlTome shows them.

All six procedures are built on api-keys' `createKeyedProcedure`: they take the key as a bearer token, and each counts
against its client's request limit. The five that take a parse id answer `INVALID_ID` (400) for one that isn't a UUID,
after the key is checked.

- `POST /v1/replays` with one `file` and maybe a `visibility`: checks the file, then the daily limits (files
  sent per UTC day, by this client and, for a public one, by all of them) and the pending cap (50 files waiting on
  their parse). The limits are checked again under api-keys' lock on the client, in the transaction that records the
  parse and queues the file with `queueExtract`.
- `GET /v1/replays/{id}`: `queued`, `done`, `failed` or `expired`, from `readExtract`. Reading a parse whose match
  gave up its data has the file parsed again, so it is `queued`. That counts as a file sent today, and past
  the client's limits it stays `expired`. A done parse carries its `art` too, from `peekParseArt`: null while nobody has
  asked for the art of a match that can have some. `getReplay` in `@brawltome/api-client` answers a null by reading the
  art, which queues it, so the parse must never say `none` there: the client takes that for a match without art.
- `PATCH /v1/replays/{id}` with a `visibility`: hides or shows the match on BrawlTome. It parses and counts
  nothing, so a site can go through every replay it ever sent, and it doesn't answer with the parse, since reading one
  can have its file parsed again.
- `GET /v1/replays/{id}/data`: the trimmed result (`replayDataSchema`) from `readReplayData`, gzip-encoded
  when the caller's `Accept-Encoding` takes gzip and plain JSON otherwise, always with `Vary: Accept-Encoding`.
- `GET /v1/replays/{id}/timeline`: the full timeline (`replayTimelineSchema`) from `readReplayTimeline`,
  served like the data. A custom room read by an older parser has none (`NO_TIMELINE`).
- `GET /v1/replays/{id}/art`: where the match's art is served (`replayArtSchema`), from `readParseArt`, which
  is the read the match page does. A parse has art once its file is a match; a custom room still in `extracts` answers
  `none` with no addresses. The first read of a match's art queues its export. Sending a
  file again queues no new export.

The result is trimmed on each read. The timeline has every player's and game object's state, animations and looks. It
takes longer and few are read, so it is trimmed once per build and trim, kept in the object store and deleted with the
line it came from. Its trim (`REPLAY_TIMELINE_TRIM` in `domain/keys.ts`) goes up one whenever it keeps something new.

For a public key, `readPublicParseArt` puts new art last in the queue, and queues none past the shared daily total. Art
counts for the day it was asked for, also once a visitor moved it up.

### Keys of invited sites

```bash
DATABASE_URL=... bun run replay-api-client create --name <site> --daily-limit 500 --request-limit 100
DATABASE_URL=... bun run replay-api-client create --name <site> --public
DATABASE_URL=... bun run replay-api-client set-limits --name <site> --request-limit 400
DATABASE_URL=... bun run replay-api-client revoke --name <site>
DATABASE_URL=... bun run replay-api-client list
```

Both limits are optional on `create`: a key made without them gets the defaults in `domain/client-limits.ts` and
api-keys. `set-limits` changes either one of a site with a live key and keeps the one it does not name.

`create` writes the key to `~/.config/brawltome/replay-api-keys/<site>.key` (or `--folder <dir>`), readable by its
owner only, and prints the path, never the key. Hand it over with `pbcopy < <file>`, then delete the file. To give a
site a new key, revoke the old one and create again under the same name: the site stays the same client, so its ids go
on working and it can still hide what it sent.

## A new bh-native build

The first time the worker reports a build, every match whose file and line are kept is read again. One whose art was
asked for before is drawn again, unless its art is drawn and nothing the art export reads changed in the new line
(`domain/art/art-inputs.ts`): a build that only changes the sounds draws nothing again.

So a change in the art export itself (brawlhalla-anims) doesn't reach matches already drawn with the next build. One
that should raises the export's `FORMAT`: the worker reports the new art format, and `queueArtForFormat` draws every
uploaded match and every one whose art was asked for again, from its stored line, without reading its replay.

To read fewer matches, register the build before the worker starts on it:

```bash
DATABASE_URL=... bun run replay-build --build <build> --reread incomplete
```

The build is the name of its folder on the replay VM, such as `main-ac171e9-pgo`. `incomplete` reads the matches without
a timeline and those that failed a check, `none` reads nothing, and `all` is what a build does that nobody registered.
Skipped matches keep the line of their old build until a later build reads every match, or until they are queued by
hand.

Registering a build again changes its scope until the worker first reports it. After that it is refused, also when the
worker went back to an older build in between: what a build reads again is settled once. A misspelt build registers too,
so compare it with the newest build the command prints.

To have the build the worker runs read the skipped matches after all, such as for a build registered `incomplete` or
`none` that turned out to change more than expected, queue every match the newest build the worker reported didn't read:

```bash
DATABASE_URL=... bun run replay-build --reread-behind --dry-run
DATABASE_URL=... bun run replay-build --reread-behind
```

It takes each match whose file and line are kept, as a build registered `all` does, and leaves alone one a job already
waits for. It prints that build and how many it queued, and `--dry-run` only how many it would. Run again, it queues
nothing new but the matches whose re-read failed: those keep their old build, so each run queues them again. Before the
worker reported any build it refuses. The newest build is the one the worker first reported last, also when it has gone
back to an older one since.

In production the command runs in an api container, `--reread-behind` too:

```bash
docker exec <api container> sh -c \
  'DATABASE_URL="$(cat /run/secrets/runtime_database_url)" bun run replay-build --build <build> --reread incomplete'
```

## What it exposes

- The procedures of the site and the match pages (`api/internal.ts`) and those of the replay API (`api/replays.ts`).
  A match page gets its match's full timeline in the replay API's shape (`match-timeline.ts`), the same copy the replay
  API keeps for that file and build, for the replay viewer to play.
- `createReplayJobs`, the worker's claim and complete.
- `readReplayUsage`, api-keys' `UsageReader` for replays, and `acceptsGzip`, whether a caller's `Accept-Encoding` takes a
  gzipped body.
- `createMatchArt`, which reads a file of a match's art for the api to serve, keeping the packs read last in memory.
- `canUseReplays`: whether an account may see and upload replays, which is everyone once they are open and only the
  operators before that
- `readReplaysConfig`, for the api: reads `REPLAY_OPERATOR_ACCOUNTS` (account ids, comma separated) and
  `REPLAYS_OPEN` (`true` opens replays to everyone) into the runtime part. The buckets and the worker token are read
  by the app.
- `readPatchNotes`, which reads the newest patch notes from Brawlhalla's news feed. The app hands it to
  `createReplayJobs`, and tests hand in their own.
- `ObjectStore` (`domain/object-store.ts`), the port a bucket fills. Tests get a store in memory from
  `createMemoryObjectStore` in `@brawltome/replays/testing`, which only test files may import.

## What it needs

- `accounts`, for who uploaded a file and which player they are.
- `api-keys`, for whose key a request carries, the lock on that client, and making the keys of invited sites. Its
  runtime part, `apiKeys`, is in `ReplaysRuntime` too.
- `match-insights`, for what the match page shows from a line, and for which names are the game's weapons.
- Brawlhalla's news feed (`cms.brawlhalla.com`), for when a new patch comes out.
- The object store, for files, lines and data, and the public art bucket. The app fills both with `@brawltome/s3`.
  The procedures get both, with the operator accounts and whether replays are open, as `replays` on their runtime
  (`ReplaysRuntime`, in `api/runtime.ts`). A bucket the process has none of is null there. Without the object store
  the procedures that read or store a file fail, and the rest still answer.

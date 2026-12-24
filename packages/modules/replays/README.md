# Replays

Takes replay files, has the replay worker play them with bh-native, and keeps what came out: matches for BrawlTome's
own pages, and extracts for the replay API. Also plans and keeps the legend and map art the match page draws.

## What it owns

The `replays` schema, described in `db/tables.ts`. The main tables:

- `replay_files`: one row per file, by digest (`sha256:<hex>`). The bytes are in the object store, and this row is
  the lock that keeps them in step: whoever deletes the bytes holds it, and so does whoever revives the file.
  `is_private` says the sites that sent it keep it off BrawlTome. Its match is stored and drawn like any other, but
  hidden while nobody uploaded it here: no list, record, page or download has it (`match-visibility.ts`). Whatever
  shows a match to a visitor reads it with `findShownMatchRow` or leaves out `isHidden`.
- `uploads`: a BrawlTome player's upload of a file. One refused because the worker didn't play its patch, or failed
  itself, is queued again when the player sends the file again, and counts as sent then. Any other refusal stays.
- `jobs`: one active job per file. `parse` for a site upload, `extract` for a replay-api parse, `reparse` for a match
  on a new bh-native build. The worker claims them in that order, without the re-parses of patches it has replays
  waiting for.
- `matches`, `match_players`, `match_uploads`: a parsed file uploaded by one of its players, or by an operator, or
  a ranked game the replay API sent, which has no upload.
  A match also keeps what the match lists show and filter on, so a list never reads the object store: its queue
  (`list_queue`, counted from its players), each player's hardest string (`match_players.best_string`), when it was
  played and the time it is listed by.
  A match nobody uploaded gives up its line, timeline and art at `kept_until`: 30 days after it was stored or its data
  was read, 90 days after somebody played it back (`match-expiry.ts`). Its result, stats, best strings and insights
  stay, the insights (`insights_key`) until `INSIGHTS_VERSION` goes up. Whoever opens it again has its file parsed again
  (`reviveMatch`), while the file is kept. An uploaded match keeps everything, and so does one
  BrawlTome uses on its own pages, like the match in the docs (`keepMatch`).
- `worker_reports`: the patches the worker plays, those it loads from its library included. A patch's replay files are
  kept while it is reported (`maintenance.ts`).
- `patch_releases`: when each patch came out.
- `extracts`: a parsed file that became no match, kept for 7 days after the replay API last asked for it.
  A match whose file is parsed again also has a row here until that is done, or for 7 days when it failed.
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
art groups cut down for it and its animation packs, about 40 files) is one object, an art pack (`art-pack.ts`), so a
match costs one write and can be deleted on its own. `matches.art_manifest_key` names the pack, or the manifest of art
drawn before packs. `createMatchArt` (`match-art.ts`) reads files out of packs for the api's `/match-art` route, and
`artAddressesOf` gives the addresses for both kinds.

A job doesn't know who asked for it. When it finishes, the file becomes a match if an upload by one of its players
(or an operator) waits on it, or if the replay API waits on a ranked game; else an extract if the replay API waits
on it, else the job fails with `not-your-match`.

A replay from before patch 10.09 names its players without their ids, so nothing tells who played in it. Any upload of
one becomes a match, but it is in no player's list and not in the recent matches, and its players have no link to a
profile. Besides its own page, only the account that uploaded it finds it, in its list of older replays
(`older-matches.ts`). An account without any isn't told of that list.

A visitor's own matches, the recent ones and their older replays can be searched: each word has to be in a player's
name, a legend's or the map's, as the list shows them (`match-search.ts`). For their own matches the first page also
counts everything the search found. No index helps a search, and each word adds to it: over 200,000 matches one word
takes about 0.2 seconds, and six that find nothing 0.6. Add an index before there are many more.

A replay doesn't say when it was played, but the game writes the file as the match ends, so an upload carries the time
its file was last changed. `matches.played_at` is the earliest its uploads say, because a copy only ever has a later
one, and null when none can be right: a time from before the match's patch was out, from after the next one was, or
from after the match was read doesn't count. The lists go by `matches.listed_at`. That is `played_at`, or without one
the end of the patch's period, or when the match was read if that came first (`match-times.ts`).

A replay the replay API was sent carries no such time. Most come in as their match ends, so the lists also say when one
arrived, apart from `played_at` (`match-arrivals.ts`). They don't for a match somebody uploaded, one that came in after
its patch had ended, or two of the same player that came in closer together than the later one took to play: those were
likely sent in one go, maybe days later. An old replay that came in without another match of its players can't be told
apart, and counts as played that day.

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
again queues no new export. A match whose art was queued once is drawn again on each new parser build and art
format, like every uploaded match. The match stored last is drawn first, with those only public keys asked for after the
rest, and every ten minutes the job that has waited longest gets its turn instead, so none is passed by for good.

An art job gets three tries. After a `worker-error` it waits a minute, then 45, so a storage or network problem of some
minutes can't use them all up. A line the bucket doesn't give counts as one. Any other failure is for good at once.

## What it exposes

- Site uploads and the match pages' procedures (`api/procedures.ts`), and the worker's claim and complete through
  `createReplayJobs`. A match page gets its match's full timeline in the replay API's shape (`match-timeline.ts`),
  the same copy the replay API keeps for that file and build, for the replay viewer to play.
- For the replay API: `readReplayFile`, `storeReplayFile`, `queueExtract` and `trackReplayFile` to take a file,
  `listPendingExtracts` and `readExtract` to say where files stand, `readReplayData` for the trimmed result and
  `readReplayTimeline` for the full timeline: every player's and game object's state, animations and looks. The
  result is trimmed on each read. The timeline takes longer and few are read, so it is trimmed once per build and
  trim, kept in the object store and deleted with its extract. Its trim (`REPLAY_TIMELINE_TRIM` in `keys.ts`) goes
  up one whenever it keeps something new.
- For the replay API too: `lockReplayFile` and `setFilePrivacy`, to say whether a file is private.
- `peekParseArt`, a parse's art as it stands, by digest, or null while nobody has asked for it.
- `readParseArt`, where a parse's art is served, by digest. It is the read the match page does, so both queue the
  export the same way and follow a merge to the match that holds the art. A file that is no BrawlTome match has no
  art, and then no addresses either.
- `readPublicParseArt`, the same for a public replay API key. New art goes last in the queue, and none is queued past
  the daily total the caller gives. Art counts for the day it was asked for, also once a visitor moved it up.
- `createMatchArt`, which reads a file of a match's art for the api to serve, keeping the packs read last in memory.
- `readReplaysConfig`, for the api: reads `REPLAY_OPERATOR_ACCOUNTS` (account ids, comma separated) and
  `REPLAYS_OPEN` (`true` opens replays to everyone) into the runtime part. The buckets and the worker token are read
  by the app.
- `readPatchNotes`, which reads the newest patch notes from Brawlhalla's news feed. The app hands it to
  `createReplayJobs`, and tests hand in their own.
- `ObjectStore` (`object-store.ts`), the port a bucket fills. Tests get a store in memory from
  `createMemoryObjectStore` in `@brawltome/replays/testing`, which only test files may import.

## What it needs

- `accounts`, for who uploaded a file and which player they are.
- `match-insights`, for what the match page shows from a line, and for which names are the game's weapons.
- Brawlhalla's news feed (`cms.brawlhalla.com`), for when a new patch comes out.
- The object store, for files, lines and data, and the public art bucket. The app fills both with `@brawltome/s3`.
  The procedures get both, with the operator accounts and whether replays are open, as `replays` on their runtime
  (`ReplaysRuntime`, in `api/runtime.ts`). A bucket the process has none of is null there. Without the object store
  the procedures that read or store a file fail, and the rest still answer.

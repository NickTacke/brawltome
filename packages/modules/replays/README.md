# Replays

Takes replay files, has the replay worker play them with bh-native, and keeps what came out: matches for BrawlTome's
own pages, and extracts for the replay API. Also plans and keeps the legend and map art the match page draws.

## What it owns

The `replays` schema, described in `db/tables.ts`. The main tables:

- `replay_files`: one row per file, by digest (`sha256:<hex>`). The bytes are in the object store, and this row is
  the lock that keeps them in step: whoever deletes the bytes holds it, and so does whoever revives the file.
- `uploads`: a BrawlTome player's upload of a file.
- `jobs`: one active job per file. `parse` for a site upload, `extract` for a replay-api parse, `reparse` for a match
  on a new bh-native build. The worker claims them in that order.
- `matches`, `match_players`, `match_uploads`: a parsed file uploaded by one of its players, or by an operator, or
  a ranked game the replay API sent, which has no upload.
- `extracts`: a parsed file that became no match, kept for 7 days after the replay API last asked for it.
- `art_jobs`, `art_files`, `map_files`, `set_indexes`: the art the match page draws. A patch's set index names its
  pre-drawn sets, and its match jobs are drawn from them only while an operator has switched it on
  (`switchSets`). It starts off, and a predraw in a new set format switches it off again; a redraw in the same
  format keeps it. Switched off, new art is drawn per match as before, jobs already running finish as they started,
  and stored art stays.

A match's art is stored in two parts. Files other matches can share (sheets, map files, sets and the objects' art
groups) are single objects in the art bucket, listed in `art_files`. What only that match draws with (its manifest, the
art groups cut down for it and its animation packs, about 40 files) is one object, an art pack (`art-pack.ts`), so a
match costs one write and can be deleted on its own. `matches.art_manifest_key` names the pack, or the manifest of art
drawn before packs. `createMatchArt` (`match-art.ts`) reads files out of packs for the api's `/match-art` route, and
`artAddressesOf` gives the addresses for both kinds.

A job doesn't know who asked for it. When it finishes, the file becomes a match if an upload by one of its players
(or an operator) waits on it, or if the replay API waits on a ranked game; else an extract if the replay API waits
on it, else the job fails with `not-your-match`.

A match a player uploaded has its art queued as it is stored. One the replay API brought in waits for the first
visitor who opens it or the first client that asks for its art, since most of them are never watched. Sending a file
again queues no new export. A match whose art was queued once is drawn again on each new parser build and art
format, like every uploaded match.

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
- `ObjectStore` (`object-store.ts`), the port a bucket fills. Tests get a store in memory from
  `createMemoryObjectStore` in `@brawltome/replays/testing`, which only test files may import.

## What it needs

- `accounts`, for who uploaded a file and which player they are.
- `match-insights`, for what the match page shows from a line, and for which names are the game's weapons.
- The object store, for files, lines and data, and the public art bucket. The app fills both with `@brawltome/s3`.
  The procedures get both, with the operator accounts and whether replays are open, as `replays` on their runtime
  (`ReplaysRuntime`, in `api/runtime.ts`). A bucket the process has none of is null there. Without the object store
  the procedures that read or store a file fail, and the rest still answer.

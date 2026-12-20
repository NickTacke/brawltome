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
- `art_jobs`, `art_files`, `map_files`, `set_indexes`: the art the match page draws.

A job doesn't know who asked for it. When it finishes, the file becomes a match if an upload by one of its players
(or an operator) waits on it, or if the replay API waits on a ranked game; else an extract if the replay API waits
on it, else the job fails with `not-your-match`.

A match somebody waits on has its art queued as it is stored. A match the replay API alone brought in waits for the
first visitor who opens it or the first art read of its parse, so a partner's files don't fill the worker's queue
with art nobody looks at.

That means a partner can queue exports too, by reading the art of each parse. The key's daily parse limit bounds
it: a client can only ever ask for the art of the files it was allowed to send, so the queue it can add to the
worker is at most that many matches a day.

## What it exposes

- Site uploads and the match pages' procedures (`api/procedures.ts`), and the worker's claim and complete through
  `createReplayJobs`.
- For the replay API: `readReplayFile`, `storeReplayFile`, `queueExtract` and `trackReplayFile` to take a file,
  `listPendingExtracts` and `readExtract` to say where files stand, `readReplayData` for the trimmed result and
  `readReplayTimeline` for the full timeline: every player's and game object's state, animations and looks. Both
  are trimmed once per build and trim, kept in the object store, and deleted with their extract. The trims
  (`REPLAY_DATA_TRIM`, `REPLAY_TIMELINE_TRIM` in `keys.ts`) go up one whenever a trim keeps something new.
- `readParseArt`, where a parse's art is served, by digest. It is the read the match page does, so both queue the
  export the same way and follow a merge to the match that holds the art. A file that is no BrawlTome match has no
  art, and then no addresses either.

## What it needs

- `accounts`, for who uploaded a file and which player they are.
- `match-insights`, for what the match page shows from a line, and for which names are the game's weapons.
- The object store, for files, lines and data.

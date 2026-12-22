# Replay API

Lets the sites we invite send a replay with a key and fetch the parsed match. It owns the keys and who sent which
file; parsing is the `replays` module's. A ranked game sent here becomes a public BrawlTome match with no uploader,
unless its sender keeps it private; anything else is never published. The sites read the reference at
<https://api.brawltome.app/docs>: its section text is `api/reference.ts`, the rest comes from the procedures,
`replayDataSchema`, `replayTimelineSchema` and `replayArtSchema`.

## What it owns

The `replay_api` schema, described in `db/tables.ts`:

- `clients`: one row per key, with the limits that key may spend (`daily_parse_limit` and
  `request_limit_per_window`) and whether it is public (`is_public`). Public keys also share daily totals
  (`PUBLIC_DAILY_PARSE_TOTAL` and `PUBLIC_DAILY_ART_TOTAL` in `limits.ts`), and their parses and art wait behind
  those of the invited sites. The key itself is never stored, only its sha256 (`key_hash`) and its first 8
  characters (`key_prefix`), to tell keys apart in logs. A site has one live key at a time; a revoked key keeps its
  row.
- `parses`: one row per file a client sent, by digest. A file sent again is the same parse, with `requested_at`
  moved up. Where a parse stands is never copied here: replays answers by digest. `visibility` is whether this client
  lets BrawlTome show the match. A file sent again without one keeps what it had, so a plain re-upload never publishes a
  private replay. The file itself is private only while every client that sent it says so (`visibility.ts`), which
  replays is told in the same transaction.

A key is `bt_` and 32 base62 characters. A site sends it as `Authorization: Bearer <key>`, server to server only: the
API's CORS rules allow only BrawlTome's own site and not the `Authorization` header, so a browser can't.

## Keys

```bash
DATABASE_URL=... bun run replay-api-client create --name <site> --daily-limit 500 --request-limit 100
DATABASE_URL=... bun run replay-api-client create --name <site> --public
DATABASE_URL=... bun run replay-api-client set-limits --name <site> --request-limit 400
DATABASE_URL=... bun run replay-api-client revoke --name <site>
DATABASE_URL=... bun run replay-api-client list
```

Both limits are optional on `create`: a key made without them gets the defaults in `limits.ts`. `set-limits`
changes either one on the live key and keeps the one it does not name.

`create` writes the key to `~/.config/brawltome/replay-api-keys/<site>.key` (or `--folder <dir>`), readable by its
owner only, and prints the path, never the key. Hand it over with `pbcopy < <file>`, then delete the file. To give a
site a new key, revoke the old one and create again under the same name: the new key takes over the parses of the old
one, so the site's ids go on working and it can still hide what it sent.

## Procedures

All six take the key as a bearer token, and each counts against the request budget on the client's row
(`replayApi.admitApiClient`). The five that take a parse id answer `INVALID_ID` (400) for one that isn't a UUID, after the
key is checked.

- `POST /v1/replay-api/parses` with one `file` and maybe a `visibility`: checks the file, then the daily limits (files sent per UTC day, by
  this key and, for a public one, by all of them) and
  the pending cap (50 files waiting on their parse). The limits are checked again under a lock on the client's row,
  in the transaction that records the parse and queues the file with replays' `queueExtract`.
- `GET /v1/replay-api/parses/{id}`: `queued`, `done`, `failed` or `expired`, from replays' `readExtract`. Reading a
  ranked parse whose match gave up its data has the file parsed again, so it is `queued`. That counts as a file sent
  today, and past the client's limits it stays `expired`. A done
  parse carries its `art` too, from replays' `peekParseArt`: null while nobody has asked for the art of a match that
  can have some. `getReplay` in `@brawltome/api-client` answers a null by reading the art, which queues it, so the
  parse must never say `none` there: the client takes that for a match without art.
- `PATCH /v1/replay-api/parses/{id}` with a `visibility`: hides or shows the match on BrawlTome. It parses and counts
  nothing, so a site can go through every replay it ever sent, and it doesn't answer with the parse, since reading one
  can have its file parsed again.
- `GET /v1/replay-api/parses/{id}/data`: the trimmed result (`replayDataSchema`) from replays' `readReplayData`,
  gzip-encoded when the caller's `Accept-Encoding` takes gzip and plain JSON otherwise, always with
  `Vary: Accept-Encoding`.
- `GET /v1/replay-api/parses/{id}/timeline`: the full timeline (`replayTimelineSchema`) from replays'
  `readReplayTimeline`, served like the data. A custom room has none (`NO_TIMELINE`).
- `GET /v1/replay-api/parses/{id}/art`: where the match's art is served (`replayArtSchema`), from replays'
  `readParseArt`, which is the read the match page does. A parse has art once its file is a BrawlTome match, which
  every ranked game is; a file that is no match answers `none` with no addresses. The first read of a match's art
  queues its export. Sending a file again queues no new export.

## What it needs

- `replays`, for storing and queueing files, reading where they stand, and where a match's art is served.
- `replays.files` and `replays.art` on its runtime, which takes replays' part (`ReplaysRuntime`). Without an art
  bucket every parse reads as having no art.
- The API reads the bearer token into the request context (`apiKey`).
- `replayApi.admitApiClient` on its runtime (`ReplayApiRuntime`): request-admission's `api-client` actor, which counts
  the request against the client's `request_limit_per_window`. The window is request-admission's, 15 minutes, and is
  the same for every client.

## Layout

- `keys.ts`: making, parsing and hashing keys
- `clients.ts`: creating, revoking and authenticating clients
- `parses.ts`, `submit.ts`, `limits.ts`: recording what a client sent, within its limits
- `accept-encoding.ts`: whether the caller's `Accept-Encoding` takes a gzipped body
- `visibility.ts`: whether BrawlTome may show what a client sent
- `parse-state.ts`: a parse as its client sees it
- `api/procedures.ts`: the six procedures
- `api/runtime.ts`: `ReplayApiRuntime`, what the API process hands the procedures
- `api/reference.ts`: the module's section of the public API reference
- `cli.ts` and `scripts/client.ts`: the `replay-api-client` command
- `migrations/`, `db/tables.ts`, `tests/`

## Public surface

- `replayApiModule`: the module object

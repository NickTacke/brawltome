# Replay API

Lets the sites we invite send a replay with a key and fetch the parsed match. It owns the keys and who sent which
file; parsing is the `replays` module's. A ranked game sent here becomes a public BrawlTome match with no uploader;
anything else stays private to its sender. The sites read the reference at <https://api.brawltome.app/docs>: its
section text is `api/reference.ts`, the rest comes from the procedures, `replayDataSchema` and `replayTimelineSchema`.

## What it owns

The `replay_api` schema, described in `db/tables.ts`:

- `clients`: one row per key, with the limits that key may spend (`daily_parse_limit` and
  `request_limit_per_window`). The key itself is never stored, only its sha256 (`key_hash`) and its first 8
  characters (`key_prefix`), to tell keys apart in logs. A site has one live key at a time; a revoked key keeps its
  row.
- `parses`: one row per file a client sent, by digest. A file sent again is the same parse, with `requested_at`
  moved up. Where a parse stands is never copied here: replays answers by digest.

A key is `bt_` and 32 base62 characters. A site sends it as `Authorization: Bearer <key>`, server to server only: the
API's CORS rules allow only BrawlTome's own site and not the `Authorization` header, so a browser can't.

## Keys

```bash
DATABASE_URL=... bun run replay-api-client create --name <site> --daily-limit 500 --request-limit 100
DATABASE_URL=... bun run replay-api-client set-limits --name <site> --request-limit 400
DATABASE_URL=... bun run replay-api-client revoke --name <site>
DATABASE_URL=... bun run replay-api-client list
```

Both limits are optional on `create`: a key made without them gets the defaults in `limits.ts`. `set-limits`
changes either one on the live key and keeps the one it does not name.

`create` writes the key to `~/.config/brawltome/replay-api-keys/<site>.key` (or `--folder <dir>`), readable by its
owner only, and prints the path, never the key. Hand it over with `pbcopy < <file>`, then delete the file. To give a
site a new key, revoke the old one and create again.

## Procedures

All four take the key as a bearer token, and each counts against the request budget on the client's row
(`admitApiClient`). The three that take a parse id answer `INVALID_ID` (400) for one that isn't a UUID, after the
key is checked.

- `POST /v1/replay-api/parses` with one `file`: checks the file, then the daily limit (files sent per UTC day) and
  the pending cap (50 files waiting on their parse). The limits are checked again under a lock on the client's row,
  in the transaction that records the parse and queues the file with replays' `queueExtract`.
- `GET /v1/replay-api/parses/{id}`: `queued`, `done`, `failed` or `expired`, from replays' `readExtract`.
- `GET /v1/replay-api/parses/{id}/data`: the trimmed result (`replayDataSchema`) from replays' `readReplayData`,
  gzip-encoded when the caller's `Accept-Encoding` takes gzip and plain JSON otherwise, always with
  `Vary: Accept-Encoding`.
- `GET /v1/replay-api/parses/{id}/timeline`: the full timeline (`replayTimelineSchema`) from replays'
  `readReplayTimeline`, served like the data. A custom room has none (`NO_TIMELINE`).

## What it needs

- `replays`, for storing and queueing files and reading where they stand.
- The API reads the bearer token into the request context (`apiKey`).
- `admitApiClient` on the module runtime: request-admission's `api-client` actor, which counts the request against
  the client's `request_limit_per_window`. The window is request-admission's, 15 minutes, and is the same for every
  client.

## Layout

- `keys.ts`: making, parsing and hashing keys
- `clients.ts`: creating, revoking and authenticating clients
- `parses.ts`, `submit.ts`, `limits.ts`: recording what a client sent, within its limits
- `accept-encoding.ts`: whether the caller's `Accept-Encoding` takes a gzipped body
- `parse-state.ts`: a parse as its client sees it
- `api/procedures.ts`: the four procedures
- `api/reference.ts`: the module's section of the public API reference
- `cli.ts` and `scripts/client.ts`: the `replay-api-client` command
- `migrations/`, `db/tables.ts`, `tests/`

## Public surface

- `replayApiModule`: the module object

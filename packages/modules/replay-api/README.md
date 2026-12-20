# Replay API

Lets the sites we invite send a replay with a key and fetch the parsed match. It owns the keys; parsing is the
`replays` module's. A parse sent here is private to its sender and never becomes a BrawlTome match.

## What it owns

The `replay_api` schema, described in `db/tables.ts`:

- `clients`: one row per key. The key itself is never stored, only its sha256 (`key_hash`) and its first 8
  characters (`key_prefix`), to tell keys apart in logs. A site has one live key at a time; a revoked key keeps its
  row.

A key is `bt_` and 32 base62 characters. A site sends it as `Authorization: Bearer <key>`, server to server only: the
API's CORS rules allow only BrawlTome's own site and not the `Authorization` header, so a browser can't.

## Keys

```bash
DATABASE_URL=... bun run replay-api-client create --name <site> --daily-limit 500
DATABASE_URL=... bun run replay-api-client revoke --name <site>
DATABASE_URL=... bun run replay-api-client list
```

`create` writes the key to `~/.config/brawltome/replay-api-keys/<site>.key` (or `--folder <dir>`), readable by its
owner only, and prints the path, never the key. Hand it over with `pbcopy < <file>`, then delete the file. To give a
site a new key, revoke the old one and create again.

## What it needs

- The API reads the bearer token into the request context (`apiKey`).
- `admitApiClient` on the module runtime: request-admission's `api-client` actor, 100 parse requests per client per
  15 minutes.

## Layout

- `keys.ts`: making, parsing and hashing keys
- `clients.ts`: creating, revoking and authenticating clients
- `cli.ts` and `scripts/client.ts`: the `replay-api-client` command
- `migrations/`, `db/tables.ts`, `tests/`

## Public surface

- `replayApiModule`: the module object

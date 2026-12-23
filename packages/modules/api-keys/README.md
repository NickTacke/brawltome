# API keys

The keys to the public BrawlTome API, and who they belong to. A key opens every part of the API. What someone may use
of a part, such as replays a day, is that part's to count; this module only says who is asking.

## What it owns

The `api_keys` schema, described in `db/tables.ts`:

- `clients`: who uses the API, either an account (`account_id`) or a site we invited (`site_name`), with the requests
  it may send in one admission window. An account becomes a client with its first key.
- `keys`: the keys of each client. A key is `bt_` and 32 base62 characters. Only its sha256 is stored, and its first 8
  characters to tell keys apart. `last_used_at` is noted at most once a minute.

All keys of a client share its limits, so a second key brings no second allowance. An account has at most 5 live keys,
a site one. A deleted key is kept with its `revoked_at`, so whoever still sends it is told that it was revoked; an
account keeps the newest 20 of those. Deleting an account deletes its client and keys.

## Locks

Making a key and `lockApiClient` lock the client's row until their transaction ends. The first keeps an account within
its 5 keys, the second lets a part of the API check and record what a client used one request at a time.

## Layout

- `domain/keys.ts`: making, parsing and hashing keys
- `domain/clients.ts`: the types, limits and errors
- `db/authentication.ts`: whose key a request carries, and the client's lock
- `db/account-keys.ts`: listing, making and deleting an account's keys
- `db/site-keys.ts`: the same for invited sites
- `migrations/`, `db/tables.ts`, `tests/`

## What it exposes

`index.ts` exports the module object `apiKeysModule`, the functions in `db/` named above, and their types and errors.

## What it depends on

- `accounts`, whose accounts a client can belong to
- `foundation`: the database helpers

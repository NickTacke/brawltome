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

Every write to a client's keys locks the client's row until its transaction ends, which keeps an account within its 5
keys. A part of the API takes the same lock with `lockApiClient` before it records what a client used. So it can check
and count one request at a time, and a key deleted while its request was running records nothing.

## Requests with a key

An endpoint about the client itself, such as the files it sent, is built on `createKeyedProcedure`. It reads the key from the request, answers
an unknown or revoked one with a 401, counts the request against the client's limit, and hands the endpoint its
`apiClient`. The same limit covers every part of the API. The counting itself is request-admission's, which the API
process passes in as `apiKeys.admitClient` on `ApiKeysRuntime`; the window is 15 minutes.

An endpoint our own site and bot call too is built on `createKeyedOrInternalProcedure` instead. It lets in a request with
the right internal secret without a key and without counting it, and asks everyone else for a key, with the same errors.
A wrong secret gets a 401 that says so, also next to a good key. It also takes what each input field has to be, and
answers a wrong input with `INVALID_REQUEST` and the rules of the fields that were wrong.

An endpoint that records what a client used calls `lockApiClient` in its transaction, and a `KeyRevokedError` from
there becomes the same 401.

A site sends its key as `Authorization: Bearer <key>`, server to server only: the API's CORS rules allow only
BrawlTome's own site and not the `Authorization` header, so a browser can't.

## The account page

`GET /account/api` answers the keys of the signed-in account and what it used of each part of the API, a day at a time
for 30 days. `POST /account/api/keys` makes a key and `DELETE /account/api/keys/{id}` deletes one, and both answer the
same list. A new key is in that one answer and never again. Only the site calls these, with the visitor's session.

What was used is counted by the part it belongs to. Each hands the API process a `UsageReader`, which goes into
`apiKeys.usageReaders` on `ApiKeysRuntime`.

## Layout

- `domain/keys.ts`: making, parsing and hashing keys
- `domain/clients.ts`: the types, limits and errors
- `api/account-procedures.ts`: what the account page calls
- `api/keyed-procedure.ts` and `api/runtime.ts`: the two bases of the endpoints that take a key
- `api/invalid-request.ts`: what a request got wrong, in words
- `db/authentication.ts`: whose key a request carries, and the lock for recording what it used
- `db/account-keys.ts`: listing, making and deleting an account's keys
- `db/site-keys.ts`: the same for invited sites
- `migrations/`, `db/tables.ts`, `tests/`

## What it exposes

`index.ts` exports the module object `apiKeysModule`, `createKeyedProcedure` and `createKeyedOrInternalProcedure` with
their `ApiKeysRuntime`, `authenticateKey` and `lockApiClient`, and the functions for the keys of invited sites. The
functions for an account's own keys stay inside, as only the account page's procedures call them.
`@brawltome/api-keys/testing` is for tests only.

## What it depends on

- `accounts`, whose accounts a client can belong to, and which account a visitor's session is
- `contracts`: the shapes the account page gets
- `foundation`: the database helpers and the base procedure

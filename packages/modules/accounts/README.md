# Accounts

Signs visitors in with Discord, keeps their sessions, Pinned Players and themes, and verifies which Brawlhalla player is
theirs, their Primary Player.

## What it owns

The `accounts` schema:

- `users` and `oauth_identities`: one row per account with the theme it chose, and the Discord identity that signs in
  to it
- `sessions`: one row per signed-in browser, under the hash of its session token, never the token itself
- `primary_player_verification_attempts` and `primary_player_verification_outcomes`: every try at linking a player
  through Steam and how it ended. Triggers refuse an update or delete of either
- `primary_players`: which player belongs to which account, at most one each way
- `pinned_players`: each account's pins in order. A new pin is refused at 20, not counting the Primary Player
- `themes`: the themes each account made, at most 8. The site's own themes are only known to the site, so
  `users.selected_theme_id` can name one that has no row here
- `proof_effects`: one row per finished verification job, written only while the job holds its lease

The V2 import left `legacy_archive`, `legacy_import_progress`, `legacy_import_ledger`, `legacy_import_rejections` and
`legacy_import_audit_events` behind. No code uses them, and a later migration can drop them.

It also owns the `primary-player-verification` queue job.

## Layout

- `domain/accounts.ts`: the account rules (session length, token hashing, checks on pins), the types and the
  `AccountsStore` port. `domain/themes.ts` has the same for themes. No database code
- `db/`: one file per use case: `discord-identity.ts`, `sessions.ts`, `find-account.ts`, `primary-player-verification.ts`,
  `primary-monitoring.ts`, `pinned-players.ts`, `demanded-players.ts` and `proof-effects.ts`.
  `postgres-accounts-store.ts` binds them to a database as the `AccountsStore`. `themes.ts` is the `ThemesStore`
- `api/`: the oRPC procedures and the mapping to the public shapes
- `jobs/`: the verification job, its contract and what the dead-letter CLI shows for it

## Locks

These writes take an advisory lock in their transaction:

| Write                     | Locks, in order                                                      |
| ------------------------- | -------------------------------------------------------------------- |
| Discord sign-in           | `discord:<id>`                                                       |
| Completing a verification | the attempt's row, `account:<id>`, `player:<id>`, the ownership rows |
| Pin, unpin and reorder    | `account:<id>`                                                       |
| Theme writes              | `account:<id>`                                                       |

They keep one Discord user on one account, one player with one owner, pins in an unbroken order, and themes within
their limit, with no deleted one still chosen.

The order matters. Every verification takes the account before the player, so two of them can't deadlock. Pins share
the account lock with verification, so the Primary Player can't change while a pin is checked against it. A trigger
on `primary_players` takes the same account lock on every insert, so other code that writes there must hold
`account:<id>` before `player:<id>` too. A verification that found no player only locks the attempt's row, and
sessions take no advisory lock: each session write is a single statement.

## What it exposes

`index.ts` exports:

- `accountsModule`: the module object (name, migrations and the oRPC procedures under `/account`)
- `createPostgresAccounts`: the account use cases (also finding an account by its id), the monitoring snapshot of
  verified players, the ids of players someone pinned or linked, and the commit of a verification's proof effect
- `requireAccount`, for another module's calls that need a signed-in visitor
- `createAccountsJobs`, for the operations worker's job list, `accountsJobContracts`, for the app's list of job kinds,
  and `primaryPlayerVerificationContract`
- the account types other packages use: `Account`, `Accounts`, `DiscordSignInProfile` and
  `PrimaryPlayerVerificationAttempt`
- `@brawltome/accounts/dead-letter-hooks`, which shows a dead letter's proof effects in the dead-letter CLI
- `@brawltome/accounts/testing`, for tests only

## What it depends on

- `queue`: the verification job and its lease fence
- `contracts` and `foundation`: the shared API types and database helpers

The API talks to Discord and to Steam's sign-in and passes in the result. The operations worker passes in the resolver
that finds the Brawlhalla player for a Steam account, and the verification job calls it.

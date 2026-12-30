# Desktop sign-in

Signs the Windows app in to a BrawlTome account. The player clicks Sign in in the app, approves it on the site, and the
app gets a token of its own.

## What it owns

The `desktop_sign_in` schema, made by `migrations/`:

- `link_requests`: one row for each try to sign in, with the app's secret, the code both sides show, the name of the PC
  and who approved or denied it. It works for 10 minutes and is deleted after a day, when the next one starts
- `tokens`: one row for each PC that was signed in. A token stops working when it is signed out or unused for 90 days;
  the row stays. `last_used_at` is noted at most once a minute

The app's secret and its token are 32 random bytes each. Only their sha256 is stored.

## How a sign-in goes

1. The app starts a link. It keeps the secret to itself and opens the approve page with the code in its address.
2. The visitor, signed in on the site, approves or denies it. The first decision stands, also when somebody else
   opens the same link, and they are told that another account approved it. Only who approved can still take that back,
   until the app has its token. An approval leaves the app at least 2 minutes to fetch it.
3. The app asks with its secret every few seconds. The first answer after the approval has the token, and the link is
   then claimed. Storing the token and claiming the link are one statement, so two questions at once get one token.

The code is 8 characters and only opens the approve page. Whoever guesses one still needs the secret to get a token.

A token is for the app's own routes under `/desktop/v1`. It is no session and no API key: those are in other tables,
which nothing here reads.

## Layout

- `domain/`: the codes, the secrets, the device names, and how long a link and a token live
- `db/links.ts` and `db/tokens.ts`: the queries
- `db/postgres-desktop-sign-in.ts`: what the app's routes call
- `api/procedures.ts`: what the site calls for the approve page and the account page, with the visitor's session
- `migrations/`, `tests/`

## What it exposes

`index.ts` exports the module object `desktopSignInModule`, `createPostgresDesktopSignIn` with its types, how long a
link lives, and `parseUserCode` and `formatUserCode`, for the page a visitor returns to after signing in with Discord.
`@brawltome/desktop-sign-in/testing` is for tests only.

## What it depends on

- `accounts`, for the account behind a token and the one a visitor's session is
- `contracts`: the shapes the site gets
- `foundation`: the database helpers and the base procedure

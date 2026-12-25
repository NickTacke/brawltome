# Roadmap

Last reviewed 2026-12-24. GitHub issues carry `priority: now`, `priority: next` or `priority: later`; this page is the
short version and the reasoning behind the order.

**Direction:** make BrawlTome the place with the freshest data and features nobody else has (the in-game overlay,
replay analysis). Don't chase parity with other stat sites unless it serves one of those or fixes a real user complaint.

## Live since the last review

- **Replays and matches (#116):** people upload replays, every match gets its own page, and `/matches` lists them.
  Marked WIP.
- **Statistics (#244):** `/stats` shows the ladder, legend picks, busiest hours and climbers. Marked WIP. Season
  numbers are kept from Season 43 on.
- **Learn:** `/learn` shows true combos and lets people try them in the real game. Marked WIP.
- **Public API:** players, legends, guilds and replays, with a key from the account page. See the
  [API docs](https://api.brawltome.app/docs).
- **Alerts when the host is down (#364):** the alert relay pings healthchecks.io. See
  [operations/alerts.md](operations/alerts.md).
- **Pushed refresh results (#336):** the API sends them, but only the old site listened. The current site asks again
  until the new data is there.
- **Backups (#338):** pgBackRest backs up every night and tests a restore every week. See
  [operations/restore.md](operations/restore.md).

## Now

| Issue | Why now |
| --- | --- |
| #337 Preview environment | Every push to `master` deploys, so a risky change has nowhere to be tried first. The other half of the issue, a smoke test and rollback after each deploy, is live |
| #335 Search misses | "Can't find myself" is the first impression for new users. In October about 11% of searches found nothing. Since then search matches any word of a name, ignores accents and finds a player by ID |

## Next

| Issue | Notes |
| --- | --- |
| #332 Overlay rework | The main differentiator. Needs a Windows machine. `v0.2.0-beta.2` is out as a pre-release |
| #578 Match records from the overlay | Would turn the ranked results the overlay reads into match history |
| #116 Replay uploads from the desktop app | What is left of the issue: uploading is only possible on the site and through the API |
| #366 Postgres maintenance | Rebuilding the indexes took the database from 71 to 26 GB on 2026-11-03. Left: check how fast they grow back |

## Later

- #246 Desktop Windows 11 release path (signing, updater). Do it after the overlay rework.
- #119 Shareable player cards.
- #363 Discord bot: `/help`, `/leaderboard`, account linking.

## Closed as not planned

Tournaments (#117), the seed script (#122), and the V3 launch-acceptance checklists (#242, #249). The reasons are in
each issue. Earlier unfinished work is kept as `archive/*` git tags; list them with `git tag -l 'archive/*'`.

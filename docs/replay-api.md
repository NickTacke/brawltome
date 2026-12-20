# Replay API

Send a Brawlhalla `.replay` file to BrawlTome and get the parsed match back: the players, the game's own counters and
a timeline of positions, state and events. It's free and by invitation.

A ranked game you send becomes a match on BrawlTome and shows on the pages of the players in it, like any match.
Tell your users that. A game outside ranked, a custom room included, stays yours: it becomes no match, shows
nowhere, and we keep it for 7 days after you last send the file.

## Your key

We send you a key that looks like `bt_` and 32 letters and digits. Send it with every request:

```
Authorization: Bearer bt_...
```

Call the API from your server only. The key must never reach a browser, and browsers can't send it anyway. If a key
leaks, tell us: we revoke it and send you a new one.

## How it works

1. Send the file. You get a parse with an `id`, usually `queued`.
2. Ask for the parse every 10 seconds or so until its status is `done` or `failed`. Every request counts against
   your budget, so ask only for the parses you are still waiting on.
3. Once it's `done`, fetch its data and keep what you need.

All paths are under `https://api.brawltome.app/v1`.

### Send a replay

```bash
curl -H "Authorization: Bearer $BRAWLTOME_KEY" -F file=@match.replay \
  https://api.brawltome.app/v1/replay-api/parses
```

One file per request, in a form field named `file`, at most 2 MiB. Sending a file you sent before gives you the same
parse back and doesn't count against your limits again.

### Ask where a parse stands

```bash
curl -H "Authorization: Bearer $BRAWLTOME_KEY" https://api.brawltome.app/v1/replay-api/parses/<id>
```

Both this and the send answer with:

```json
{
  "id": "0b7e7f1c-2b1e-4c1a-9d3e-5f6a7b8c9d0e",
  "status": "done",
  "patch": "11.00",
  "build": "dev-58fbc3c",
  "isReliable": true,
  "failure": null
}
```

| `status` | Meaning |
| --- | --- |
| `queued` | Waiting for its turn or being parsed. |
| `done` | Parsed. `patch`, `build` and `isReliable` are set and the data is ready. |
| `failed` | Not parsed; `failure` says why. |
| `expired` | Its data is gone. Send the file again to parse it again. |

`failure` is `patch-not-supported` when the replay is from a patch our parser doesn't play yet; send it again after
we've caught up. Anything else is `parse-failed`.

`build` is the version of our parser that read the file. `isReliable` is false when the parse didn't match all of the
game's own counters, so some numbers may be off.

### Fetch the data

```bash
curl --compressed -H "Authorization: Bearer $BRAWLTOME_KEY" \
  https://api.brawltome.app/v1/replay-api/parses/<id>/data
```

The body is JSON. Send `Accept-Encoding: gzip` and it comes gzipped, with `Content-Encoding: gzip`; most HTTP
clients ask for that and unpack it for you, and with curl you pass `--compressed`. Without it you get the plain
JSON. A 1v1 is about 50 KB gzipped and 2v2 about 100 KB.

Data is kept for at least 7 days after you last sent the file. After that the parse reads as `expired`. A ranked
game's data is kept as long as its match, so it doesn't expire.

## The data, version 1

The full schema is `ReplayData` in <https://api.brawltome.app/openapi.json>, under the data path's response.

- `version`: 1. Fields are only ever added, never removed or changed. If that ever has to happen, this number goes
  up. Don't reject data that has fields you don't know.
- `build`, `patch`, `isReliable`: as in the parse.
- `match`: map, mode, queue, whether it was ranked, custom or in teams, the number of stocks (null for a timed match),
  `durationMs`, and each player's `slot`, `team`, `brawlhallaId`, `name` and legend.
- `stats`: the game's own end-of-match counters per slot: damage, KOs, deaths, dodges, jumps, dashes, time in the air,
  on the ground and on walls, and counters per weapon. Only the game's own weapons are listed, not items like
  mines or bombs.
- `timeline`: null for a custom room, which the game records no timeline for. Otherwise:
  - `stepMs`, `startStep`, `endStep`: the match runs in steps of `stepMs` milliseconds. Every time below is a step.
  - `events`: attacks, hits (with damage and where they landed), KOs, dodges, jumps, dashes, weapon pickups, throws
    and drops, and respawns, in step order.
  - `positions`: one `x` and `y` per player every `every` steps, from step `from`.
  - `state`: per player, how facing, damage, stocks, weapon, move, hitstun, dodging, being in the air, air jumps used
    and invulnerability change over the match. Each is a list of `[step, value]` pairs, recorded when the value
    changes.

## Errors

An error comes with an HTTP status and a JSON body like:

```json
{ "defined": true, "code": "DAILY_LIMIT", "status": 429, "message": "...", "data": { "retryAfterSeconds": 3600 } }
```

| Status | `code` | What to do |
| --- | --- | --- |
| 401 | `UNAUTHORIZED` | Send your key as `Authorization: Bearer <key>`. |
| 401 | `KEY_REVOKED` | This key no longer works. Ask us for a new one. |
| 413 | `FILE_TOO_LARGE` | Replay files are at most 2 MiB; this one isn't a replay. |
| 422 | `NOT_A_REPLAY` | The file isn't a Brawlhalla replay. |
| 429 | `RATE_LIMITED` | More requests in 15 minutes than your key allows, sends and reads together. Wait `data.retryAfterSeconds`. |
| 429 | `DAILY_LIMIT` | Your files for today are used up. It starts over at midnight UTC, in `data.retryAfterSeconds`. |
| 429 | `TOO_MANY_PENDING` | 50 of your files are still waiting. Send more once some are done. |
| 404 | `NOT_FOUND` | You have no parse with this id. |
| 409 | `NOT_DONE` | The data isn't there: the parse isn't `done`. |
| 400 | `BAD_REQUEST` | No `file` in the form, or an id that isn't one. |

Both limits are set with your key: how many files you may send a day, and how many requests you may make in 15
minutes. If you need more, ask.

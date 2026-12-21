# @brawltome/api-client

A typed client for the [BrawlTome replay API](https://api.brawltome.app/docs). Upload a Brawlhalla `.replay` file,
wait for the parse, and read the match: players, end-of-match stats and the full timeline.

Keys are issued per site on request. Use the client on your server only: a key never belongs in a browser.

## Install

```sh
npm i @brawltome/api-client
```

Works anywhere with `fetch`: Node 20.3+, Bun, Deno and edge runtimes. No dependencies.

## Example

```ts
import { readFile } from 'node:fs/promises'
import { createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

const uploaded = await brawltome.uploadReplay(await readFile('match.replay'), 'match.replay')
const parse = await brawltome.waitForParse(uploaded.id, { timeoutMs: 5 * 60_000 })

if (parse.status !== 'done') {
  throw new Error(`parse ${parse.id} ended as ${parse.status} (${parse.failure ?? 'no reason'})`)
}

const data = await brawltome.getData(parse.id)
const timeline = await brawltome.getTimeline(parse.id)

console.log(data.match.mapName, timeline.events.length)
```

## A replay for a viewer

`getReplay(id)` reads everything [`@brawltome/replay-viewer`](https://www.npmjs.com/package/@brawltome/replay-viewer)
needs in one answer. Serve it from a route of your own, so the key stays on your server:

```ts
const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

// POST /api/replays, with the .replay file as the body
export const upload = async (request: Request) => Response.json(await brawltome.uploadReplay(await request.blob()))
// GET /api/replays/:id
export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))
```

| `state` | Has | Means |
| --- | --- | --- |
| `parsing` | `id` | the file is being read, about 10 s |
| `drawing` | `match` | BrawlTome is drawing the legends and the map, about a minute |
| `ready` | `match`, `timeline`, `art` | everything to play it back |
| `failed` | `reason`, `match` when it was read | it can't be played back |

| `reason` | Means |
| --- | --- |
| `patch-not-supported` | the parser doesn't play this patch yet; try again after an update |
| `parse-failed` | the file couldn't be read |
| `expired` | an unranked game's data is kept 7 days; send the file again |
| `no-timeline` | a custom room records no timeline |
| `no-art` | BrawlTome draws only ranked games |
| `art-failed` | drawing the match failed |

Within one running process, a poll while the art is drawn costs one request: the client keeps the match of the 200
replays it read last, and two asks for one replay at once share one read. A fresh process, such as a new serverless
instance, reads the match once more. `waitForReplay(id, options?)` polls until the replay is `ready` or `failed`, for
scripts.

The match and timeline of a `ready` replay don't change, but its art moves when BrawlTome redraws it, so keep the
answer for minutes, not days. An unknown id or a spent rate limit throws a `BrawltomeApiError`; answer with its
`status` so the viewer can say what happened.

## API

| Call | Returns |
| --- | --- |
| `createClient({ key, baseUrl?, fetch? })` | the client |
| `uploadReplay(file, fileName?)` | the parse, usually `queued`. `file` is a `Blob`, `Uint8Array` (a Node `Buffer` too) or `ArrayBuffer` |
| `getParse(id)` | the parse: `queued`, `done`, `failed` or `expired` |
| `waitForParse(id, { intervalMs?, timeoutMs?, signal? })` | the parse once it's `done`, `failed` or `expired` |
| `getData(id)` | `ReplayData`: players and end-of-match stats |
| `getTimeline(id)` | `ReplayTimeline`: every step of the players and game objects |
| `getArt(id)` | `ReplayArt`: where BrawlTome's own art for the match is served, once its file is a match |
| `getReplay(id)` | `Replay`: `parsing`, `drawing`, `ready` or `failed`, as above |
| `waitForReplay(id, { intervalMs?, timeoutMs?, signal? })` | the replay once it's `ready` or `failed` |

`waitForParse` polls every 10 seconds by default. On `RATE_LIMITED` it waits `retryAfterSeconds` and goes on. It
rejects with a `TimeoutError` after `timeoutMs`, or with the signal's reason when `signal` aborts.

`getArt` answers a `state` of `queued`, `ready`, `none` or `failed`, and a `done` parse carries the same as `art`.
A parse has art once its file is a BrawlTome match, which every ranked game is. Drawing starts when the parse is
done.

| State | What to do |
| --- | --- |
| `queued` | poll every 10 s or so; a match takes about a minute to draw, two when busy |
| `ready` | `manifestUrl` points at the manifest, under `baseUrl` |
| `none` | nothing is drawn for this parse and nothing will be; both addresses are `null` |
| `failed` | the last export failed; it is drawn again the next time BrawlTome rebuilds its art |

Only `queued` is worth polling. Sending the file again starts no new export, so `none` and `failed` stay as they
are until BrawlTome itself redraws.

The response types (`ReplayParse`, `ReplayData`, `ReplayTimeline`, `ReplayArt`) are generated from the
[OpenAPI document](https://api.brawltome.app/docs/openapi.json). Version 1 only adds fields. Their parts have names
too:

| Type | Is |
| --- | --- |
| `ReplayMatch` | `data.match`: map, mode, players and result |
| `ReplayMatchResult` | `data.match.result`: the winning side and slots, and how the match ended |
| `ReplayPlayer` | one of `data.match.players` |
| `ReplayPlayerStats` | one of `data.stats`: a player's end-of-match counters |
| `ReplayWeaponStats` | one of `data.stats[].weaponStats`: a weapon's time held, damage and KOs |
| `ReplayEvent`, `ReplayEventType` | one of `timeline.events` or `data.timeline.events`, and its `type` |
| `ReplayEventOf<'ko'>` | one kind of event |
| `ReplayPlayerState` | one of `timeline.state`: a player's values step by step |
| `ReplayStage` | `timeline.stage`: the level's collision lines, respawns, camera bounds and blast zones |
| `ReplayMotion` | one of `timeline.motion`: a player's place and velocity at every step |
| `ReplayHitboxRun` | one of `timeline.hitboxes`: one use of a move, the parts it asked about step by step |
| `ReplayHurtbox` | one of `timeline.hurtboxes`: a player's capsule at every step the game tested them |
| `ReplayLaunch` | one of `timeline.launches`: a hit that knocked a player back, with its angle, stun and DI |
| `ReplayCast` | one of `timeline.casts`: a move a player started, and the move it chained from |

## Errors

Every error the API answers with throws a `BrawltomeApiError`:

```ts
import { BrawltomeApiError } from '@brawltome/api-client'

try {
  await brawltome.uploadReplay(file)
} catch (error) {
  if (error instanceof BrawltomeApiError && error.code === 'DAILY_LIMIT') {
    console.log(`try again in ${error.retryAfterSeconds} s`)
  }
}
```

| Code | Status | When |
| --- | --- | --- |
| `UNAUTHORIZED`, `KEY_REVOKED` | 401 | the key is missing, wrong or revoked |
| `RATE_LIMITED` | 429 | too many requests; has `retryAfterSeconds` |
| `DAILY_LIMIT` | 429 | no uploads left today; has `retryAfterSeconds` |
| `TOO_MANY_PENDING` | 429 | 50 of your files wait on their parse |
| `FILE_TOO_LARGE` | 413 | the file is over 2 MiB |
| `NOT_A_REPLAY` | 422 | the file isn't a Brawlhalla replay |
| `INVALID_ID` | 400 | the id isn't a parse id (a UUID) |
| `NOT_FOUND` | 404 | you have no parse with this id |
| `NOT_DONE` | 409 | the parse isn't done yet |
| `NO_TIMELINE` | 404 | a custom room records no timeline |
| `UNEXPECTED_RESPONSE` | any | an answer the API doesn't document, like a proxy's error page |

`status`, `message` and `data` are on the error too. Network failures throw what `fetch` throws.

## Limits

- Requests per 15 minutes and uploads per day are set per key. Uploads reset at 00:00 UTC.
- At most 50 parses pending at once, and 2 MiB a file.
- Uploading a file again returns its existing parse and doesn't count toward the daily limit.
- Ranked replays are kept as long as the match. Unranked and custom replays are kept 7 days after the last upload,
  then the parse is `expired`: upload the file again to parse it again.

## License

MIT

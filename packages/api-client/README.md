# @brawltome/api-client

Uploads a Brawlhalla `.replay` file and reads the match back, with types for everything in it.

A typed client for the [BrawlTome replay API](https://api.brawltome.app/docs).

## Install

```sh
npm i @brawltome/api-client
```

You need a key: make one on your [account page](https://brawltome.app/account). Use it on your server only, never in a
browser. Works anywhere with `fetch`: Node 20.3+, Bun, Deno and edge runtimes. No dependencies.

## Example

`brawltome.ts` makes the client:

```ts
import { createClient } from '@brawltome/api-client'

export const brawltome = createClient({
  key: process.env.BRAWLTOME_KEY!,
})
```

`upload.ts` sends a file and reads the match:

```ts
import { readFile } from 'node:fs/promises'
import { brawltome } from './brawltome'

const file = await readFile('match.replay')
const { id } = await brawltome.uploadReplay(file)

// about 10 seconds
const parse = await brawltome.waitForParse(id, { timeoutMs: 5 * 60_000 })

if (parse.status !== 'done') {
  throw new Error(`parse ${id} ended as ${parse.status} (${parse.failure ?? 'no reason'})`)
}

const { match } = await brawltome.getData(id)

console.log(match.mapName, match.result.winningSlots)
```

## A replay for a viewer

`getReplay(id)` answers everything [`@brawltome/replay-viewer`](https://www.npmjs.com/package/@brawltome/replay-viewer)
needs. Serve it from a route of your own:

```ts
// POST /api/replays, with the .replay file as the body
export const upload = async (request: Request) => Response.json(await brawltome.uploadReplay(await request.blob()))
// GET /api/replays/:id
export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))
```

| `state` | Has | Lasts |
| --- | --- | --- |
| `parsing` | `id` | about 10 s, longer for an older patch |
| `drawing` | `match` | 10 to 20 s, longer when busy or for an older patch |
| `ready` | `match`, `timeline`, `art` | |
| `failed` | `reason`, `match` when it was read | |

| `reason` | Means |
| --- | --- |
| `patch-not-supported` | the replay is from before patch 8.03, or too new for the parser yet; try a new one again after an update |
| `parse-failed` | the file couldn't be read |
| `expired` | the data was deleted, see [Limits](#limits) |
| `no-timeline` | a custom room records no timeline |
| `no-art` | BrawlTome draws only ranked games |
| `art-failed` | drawing the match failed, or all accounts together used up today's drawings; those start over at 00:00 UTC |

Within one process the client keeps the match of the last 200 replays it read, so a poll while the art is drawn
costs one request, and concurrent calls for one replay share one read. A new process, such as a fresh serverless
instance, starts empty.

`getReplay` starts the drawing of a match once it's read, so call it when somebody opens the replay. To store a result right
after an upload, `waitForParse` and `getData` are enough.

A `ready` replay's match and timeline don't change, but its art moves when BrawlTome redraws it: cache the answer
for minutes, not days. An unknown id or a spent rate limit throws a `BrawltomeApiError`; answer with its `status`.

## Private replays

A ranked replay you upload becomes a public match on BrawlTome with the file to download, from patch 10.09 on also on
its players' profiles. Unranked and custom ones never do. To keep a ranked one off BrawlTome, send it as `private`:

```ts
const { id } = await brawltome.uploadReplay(file, { visibility: 'private' })

// later, when the player wants to share it
await brawltome.setVisibility(id, 'public')
```

All your own calls work the same for a private replay, `getReplay` and its art too. `setVisibility` also hides
replays you sent before, and doesn't count as an upload.

It covers the file, not the game: the match still shows on BrawlTome when a player uploads the same file there, when
another site sent it as `public`, or when an opponent uploads their own recording.

## API

| Call | Returns |
| --- | --- |
| `createClient({ key, baseUrl?, fetch? })` | the client |
| `uploadReplay(file, { fileName?, visibility? })` | the parse, usually `queued`. `file` is a `Blob`, `Uint8Array` (a Node `Buffer` too) or `ArrayBuffer`. A string in place of the options is the file name |
| `setVisibility(id, visibility)` | nothing, once the replay is `public` or `private` |
| `getParse(id)` | the parse: `queued`, `done`, `failed` or `expired` |
| `waitForParse(id, { intervalMs?, timeoutMs?, signal? })` | the parse once it's `done`, `failed` or `expired` |
| `getData(id)` | `ReplayData`: players and end-of-match stats |
| `getTimeline(id)` | `ReplayTimeline`: every step of the players and game objects |
| `getArt(id)` | `ReplayArt`: where the match's art is. The first call for a ranked match starts the drawing; `art` on its `done` parse is null while nobody asked for it |
| `getReplay(id)` | `Replay`: `parsing`, `drawing`, `ready` or `failed` |
| `waitForReplay(id, { intervalMs?, timeoutMs?, signal? })` | the replay once it's `ready` or `failed` |

`waitForParse` polls every 10 seconds by default. On `RATE_LIMITED` it waits `retryAfterSeconds` and goes on. It
rejects with a `TimeoutError` after `timeoutMs`, or with the signal's reason when `signal` aborts.

`ReplayArt` has a `state` of `queued`, `ready`, `none` or `failed`. Only `queued` is worth polling, every 5 s or
so: drawing takes 10 to 20 seconds, longer when busy. The
[reference](https://api.brawltome.app/docs/reference/replay-api#art) says what each state means.

The response types are generated from the [OpenAPI document](https://api.brawltome.app/docs/openapi.json). Version 1
only adds fields. Their parts have names too:

| Type | Is |
| --- | --- |
| `ReplayVisibility` | `parse.visibility`: `public` or `private` |
| `ReplayMatch` | `data.match` |
| `ReplayMatchResult` | `data.match.result` |
| `ReplayPlayer` | one of `data.match.players` |
| `ReplayPlayerStats` | one of `data.stats` |
| `ReplayWeaponStats` | one of `data.stats[].weaponStats` |
| `ReplayEvent`, `ReplayEventType` | one of `timeline.events` or `data.timeline.events`, and its `type` |
| `ReplayEventOf<'ko'>` | one kind of event |
| `ReplayPlayerState` | one of `timeline.state` |
| `ReplayStage` | `timeline.stage` |
| `ReplayMotion` | one of `timeline.motion` |
| `ReplayHitboxRun` | one of `timeline.hitboxes` |
| `ReplayHurtbox` | one of `timeline.hurtboxes` |
| `ReplayLaunch` | one of `timeline.launches` |
| `ReplayCast` | one of `timeline.casts` |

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
| `DAILY_LIMIT` | 429 | no uploads left today, for you or for all accounts together; has `retryAfterSeconds` |
| `TOO_MANY_PENDING` | 429 | 50 of your files wait on their parse |
| `FILE_TOO_LARGE` | 413 | the file is over 2 MiB |
| `NOT_A_REPLAY` | 422 | the file isn't a Brawlhalla replay |
| `INVALID_ID` | 400 | the id isn't a parse id (a UUID) |
| `INVALID_VISIBILITY` | 400 | the visibility isn't `public` or `private` |
| `NOT_FOUND` | 404 | you have no parse with this id |
| `NOT_DONE` | 409 | the parse isn't done yet |
| `NO_TIMELINE` | 404 | a custom room records no timeline |
| `UNEXPECTED_RESPONSE` | any | an answer the API doesn't document, like a proxy's error page |

`status`, `message` and `data` are on the error too. Network failures throw what `fetch` throws.

## Limits

- 100 requests per 15 minutes and 100 uploads a day, all your keys together. Uploads reset at 00:00 UTC.
- At most 50 parses pending at once, and 2 MiB a file.
- Uploading a file again on the same day returns its existing parse and doesn't count toward the daily limit.
- Ranked replays are kept 30 days after the last read, and 90 days after somebody watched them. After that,
  `getParse`, `waitForParse`, `getReplay` and `waitForReplay` have the file parsed again, which counts as an upload.
  `getData`, `getTimeline` and `getArt` throw `NOT_DONE` until it is. Once BrawlTome no longer runs their patch, or while
  your daily limit is used up, the parse is `expired`.
- Unranked and custom replays are kept 7 days after the last upload, then the parse is `expired` and the file can be
  uploaded again.

## License

MIT

# BrawlTome replay API

Send a Brawlhalla `.replay` file and get the match back: who played, each player's stats, and every step of the
match. `@brawltome/replay-viewer` plays it back on your page in the game's own art.

Keys are per site and invite only. Keep yours on your server: anyone with it can upload on your daily limit.

## Play a replay on your page

```sh
npm i @brawltome/api-client @brawltome/replay-viewer
```

Two routes on your server. One takes the file, one answers the viewer:

```ts
import { createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

// POST /replays, with the .replay file as the body
export const upload = async (request: Request) => {
  const parse = await brawltome.uploadReplay(await request.blob())

  return Response.json(parse)
}

// GET /replays/:id
export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))
```

`uploadReplay` answers with the parse. Keep its `id` with the match on your side, then point the viewer at the
second route:

```tsx
import { ReplayViewer } from '@brawltome/replay-viewer'

<ReplayViewer src={`/replays/${parseId}`} />
```

That's it. The viewer asks the route again on its own while BrawlTome reads the file (about 10 s) and draws the match
(about a minute), then plays it.

| `getReplay` answers | Means |
| --- | --- |
| `parsing` | the file is being read |
| `drawing` | the match is read, BrawlTome draws the legends and the map |
| `ready` | everything to play it back |
| `failed` | it can't be played back; `reason` says why |

An unknown id or a spent rate limit throws a `BrawltomeApiError`. Answer with its `status`, so the viewer can say
the replay wasn't found or ask again later. The [replay-viewer page](/docs/replay-viewer) shows how.

## Without the packages

The same in plain HTTP. Base URL `https://api.brawltome.app/v1`, the key as a bearer token:

```sh
curl https://api.brawltome.app/v1/replay-api/parses \
  -H "Authorization: Bearer $BRAWLTOME_KEY" \
  -F file=@match.replay
# {"id":"…","status":"queued",…}

curl https://api.brawltome.app/v1/replay-api/parses/$ID \
  -H "Authorization: Bearer $BRAWLTOME_KEY"
# poll every 10 s until status is done, failed or expired

curl https://api.brawltome.app/v1/replay-api/parses/$ID/data \
  -H "Authorization: Bearer $BRAWLTOME_KEY" --compressed
```

`/data` has the match and each player's stats, `/timeline` every step for your own replay player, and `/art` where
the match art is served. The [HTTP API page](/docs/reference) lists every field.

## Packages

| Package | Runs on | For |
| --- | --- | --- |
| [`@brawltome/api-client`](/docs/api-client) | your server | typed calls, `getReplay` for the viewer |
| [`@brawltome/replay-viewer`](/docs/replay-viewer) | the page, React | plays a match back in the game's art |
| [`@brawltome/replay-core`](/docs/replay-core) | anywhere | the timeline helpers the viewer uses, to draw a match your own way |

The [OpenAPI document](/docs/openapi.json) describes the HTTP API, for generating a client in another language.

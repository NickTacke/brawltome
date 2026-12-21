# Show replays on your site

Take a Brawlhalla `.replay` file, send it to BrawlTome from your server, and play the match back on your page in the
game's own art.

You need a key. Keep it on your server: anyone with it can upload on your daily limit.

## Install the packages

`@brawltome/api-client` runs on your server, `@brawltome/replay-viewer` on the page. The viewer needs React 18.2
or 19.

```sh Terminal
npm i @brawltome/api-client @brawltome/replay-viewer
```

## Add two routes to your server

One takes the file, one answers the viewer.

`uploadReplay` answers with the parse. Keep its `id` with the match on your side.

```ts server.ts
import { createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

// POST /replays, with the .replay file as the body
export const upload = async (request: Request) => {
  const parse = await brawltome.uploadReplay(await request.blob())

  return Response.json(parse)
}

// GET /replays/:id
export const replay = async (id: string) => {
  const replay = await brawltome.getReplay(id)

  return Response.json(replay)
}
```

## Put the viewer on the page

Point it at the second route, with the `id` you kept.

That's it. The viewer asks the route again on its own until the match is ready, then plays it.

```tsx page.tsx
import { ReplayViewer } from '@brawltome/replay-viewer'

<ReplayViewer src={`/replays/${parseId}`} />
```

## Pass errors on

An unknown id or a spent rate limit throws a `BrawltomeApiError`. Answer with its `status`, so the viewer can say
the replay wasn't found or ask again later. This `replay` takes the place of the one above.

The [replay-viewer page](/docs/replay-viewer) lists what the viewer shows for each answer.

```ts server.ts
import { BrawltomeApiError } from '@brawltome/api-client'

export const replay = async (id: string) => {
  try {
    return Response.json(await brawltome.getReplay(id))
  } catch (error) {
    if (error instanceof BrawltomeApiError) {
      return Response.json({ error: error.code }, { status: error.status })
    }

    throw error
  }
}
```

---

## While the replay is read and drawn

`getReplay` answers with a `state` the whole time, and the viewer shows each one. A replay goes from `parsing` to
`drawing` to `ready`, or ends as `failed`.

| `state` | Lasts | Answer has | Means |
| --- | --- | --- | --- |
| `parsing` | about 10 s | `id` | the file is being read |
| `drawing` | about a minute | `id`, `match` | BrawlTome draws the legends and the map |
| `ready` | | `id`, `match`, `timeline`, `art` | everything to play it back |
| `failed` | | `id`, `reason`, `match` when it was read | it can't be played back |

`reason` is one of `patch-not-supported`, `parse-failed`, `expired`, `no-timeline`, `no-art` or `art-failed`. The
[api-client page](/docs/api-client) says what each means.

## Without the packages

The same in plain HTTP: the base URL is `https://api.brawltome.app/v1` and the key goes in as a bearer token.

`/data` has the match and each player's stats, `/timeline` every step for your own replay player, and `/art` where
the match art is served. The [Replay API reference](/docs/reference/replay-api) lists every field.

```sh curl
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

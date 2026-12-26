# Show replays on your site

Upload a Brawlhalla `.replay` file from your server and play the match back on your page, in the game's own art.

You need a [key](/docs#authentication). Keep it on your server.

![A ranked 1v1 in the viewer: Teros hits Volkov with an axe, over the control bar](https://api.brawltome.app/docs/stills/viewer.webp)

## Install the packages

`@brawltome/api-client` runs on your server, `@brawltome/replay-viewer` on the page. The viewer needs React 18.2
or 19.

```sh Terminal
npm i @brawltome/api-client @brawltome/replay-viewer
```

## Add two routes to your server

One takes the file, one answers the viewer. Store the `id` that `uploadReplay` returns.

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

Point it at the second route, with the `id` you stored. The viewer asks the route again until the match is ready,
then plays it.

```tsx page.tsx
import { ReplayViewer } from '@brawltome/replay-viewer'

<ReplayViewer src={`/replays/${parseId}`} />
```

## Pass errors on

An unknown id or a spent rate limit throws a `BrawltomeApiError`. Answer with its `status`, so the viewer can say
the replay wasn't found or ask again later. This `replay` replaces the one above.

The [replay-viewer README](https://github.com/NickTacke/brawltome/tree/master/packages/replay-viewer#what-it-shows)
lists what the viewer shows for each answer.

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

`getReplay` always answers with a `state`, and the viewer shows each one. The first call for a match starts its
drawing, so call it when somebody opens the replay. Replays from patch 8.03 on work, and those of older patches take
longer, often a minute in all.

| `state` | Lasts | Answer has | Means |
| --- | --- | --- | --- |
| `parsing` | about 10 s | `id` | the file is being read |
| `drawing` | 10 to 20 s | `id`, `match` | BrawlTome draws the legends and the map |
| `ready` | | `id`, `match`, `timeline`, `art` | everything to play it back |
| `failed` | | `id`, `reason`, `match` when it was read | it can't be played back |

`reason` is one of `patch-not-supported`, `parse-failed`, `expired`, `no-timeline`, `no-art` or `art-failed`. The
[api-client page](/docs/api-client#why-a-replay-failed) says what each means.

## Keep a replay private

A ranked or unranked replay you upload becomes a public match on BrawlTome, from patch 10.09 on also on its players'
profiles. A custom room doesn't, until one of its players uploads it on BrawlTome. When a player doesn't want theirs
there, send it as `private` and it shows on your site only. `setVisibility` changes it later, also for replays you sent
before.

Please use `private` only when a player asks for it. It is about what BrawlTome shows, it doesn't protect the data.

```ts server.ts
const parse = await brawltome.uploadReplay(file, { visibility: 'private' })

await brawltome.setVisibility(parse.id, 'public')
```

## Without the packages

The same calls in plain HTTP.

`/data` has the match and each player's stats, `/timeline` every step for your own replay player, and `/art` where
the match art is served, drawn once you ask for it. The [Replays reference](/docs/reference/replays) lists
every field.

```sh curl
curl https://api.brawltome.app/v1/replays \
  -H "Authorization: Bearer $BRAWLTOME_KEY" \
  -F file=@match.replay
# {"id":"…","status":"queued",…}

curl https://api.brawltome.app/v1/replays/$ID \
  -H "Authorization: Bearer $BRAWLTOME_KEY"
# poll every 10 s until status is done, failed or expired

curl https://api.brawltome.app/v1/replays/$ID/data \
  -H "Authorization: Bearer $BRAWLTOME_KEY" --compressed
```

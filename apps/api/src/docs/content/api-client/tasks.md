## Feed the viewer

One route takes the file, one answers the viewer. The viewer asks again by itself until the match
is ready. [Pass errors on](/docs/guides/replays#pass-errors-on), so it can say when a replay isn't found.

```ts server.ts
// POST /replays, with the file as the body
export async function upload(request: Request) {
  const file = await request.blob()

  return Response.json(await brawltome.uploadReplay(file))
}

// GET /replays/:id
export async function replay(id: string) {
  return Response.json(await brawltome.getReplay(id))
}
```

![The viewer playing a match, over its control bar](https://api.brawltome.app/docs/stills/viewer.webp)

## Wait for a match

It asks every 10 seconds until the replay is ready or has failed. Leave `timeoutMs` out to wait as long as it takes.

```ts wait.ts
const replay = await brawltome.waitForReplay(id, {
  timeoutMs: 5 * 60_000,
})

if (replay.state === 'failed') {
  console.log(replay.reason)
}
```

```ts Console
patch-not-supported
```

## Keep a replay private

A ranked or unranked replay becomes a public match on BrawlTome, unless you send it as `private`. Use that when a player
asks for it. `getReplay` still answers everything, so your own page shows it as before.

```ts private.ts
const { id } = await brawltome.uploadReplay(file, {
  visibility: 'private',
})

// later, when the player wants to share it
await brawltome.setVisibility(id, 'public')
```

## Show the stats

`stats` has one entry per player, matched by `slot`.

```ts stats.ts
const { match, stats } = await brawltome.getData(id)

for (const { slot, kos, deaths } of stats) {
  const player = match.players.find(
    (one) => one.slot === slot,
  )

  console.log({ name: player?.name, kos, deaths })
}
```

```ts Console
{ name: 'Player A', kos: 3, deaths: 1 }
{ name: 'Player B', kos: 1, deaths: 3 }
```

## Find every KO

A timeline lists what happened, each at its step. `killer` and `player` are slots, and `killer`
is null when nobody scored the KO.

```ts knockouts.ts
const timeline = await brawltome.getTimeline(id)
const { events, startStep, stepMs } = timeline

for (const event of events) {
  if (event.type === 'ko') {
    const { step, killer, player } = event
    const seconds = ((step - startStep) * stepMs) / 1000

    console.log({ seconds, killer, player })
  }
}
```

```ts Console
{ seconds: 51.472, killer: 1, player: 2 }
{ seconds: 75.36, killer: 2, player: 1 }
{ seconds: 109.68, killer: 1, player: 2 }
{ seconds: 156.464, killer: 1, player: 2 }
```

## Draw it your own way

[`replay-core`](/docs/replay-core) reads a timeline at any step: the players, the stage and the game's camera.

```ts draw.ts
import {
  poseAt,
  timelineFromReplay,
} from '@brawltome/replay-core'

const answer = await brawltome.getTimeline(id)
const timeline = timelineFromReplay(answer)
const pose = poseAt(timeline, 1, step)
```

![The whole stage, with its collision lines in white and its blast zones in red](https://api.brawltome.app/docs/stills/stage.webp)

## Handle an error

The API's errors have a `code` and a `status`. When the network fails, you get what `fetch` throws.

```ts upload.ts
import { BrawltomeApiError } from '@brawltome/api-client'

try {
  await brawltome.uploadReplay(file)
} catch (error) {
  if (!(error instanceof BrawltomeApiError)) {
    throw error
  }

  const { code, status, retryAfterSeconds } = error

  console.log({ code, status, retryAfterSeconds })
}
```

```ts Console
{
  code: 'DAILY_LIMIT',
  status: 429,
  retryAfterSeconds: 5460,
}
```

## Cache a replay

A ready match stays the same, but its art moves when it is drawn again. So keep the answer for minutes, not days.

```ts server.ts
const replay = await brawltome.getReplay(id)
const isReady = replay.state === 'ready'

return Response.json(replay, {
  headers: {
    'cache-control': isReady ? 'max-age=300' : 'no-store',
  },
})
```

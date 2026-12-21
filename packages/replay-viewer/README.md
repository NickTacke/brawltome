# @brawltome/replay-viewer

A React component that plays a Brawlhalla match back from the [BrawlTome replay API](https://api.brawltome.app/docs)
on a canvas, drawn with your own art. It plays at game speed with a follow camera, scrubbing, frame steps, speeds from
0.25x to 2x, keyboard shortcuts and overlays for inputs, paths and damage.

It comes with plain art (slot-coloured figures that show facing and the held weapon), so it works before you write
any art of your own, and with `brawltomeArt` for the real game art of a match BrawlTome has drawn.

The viewer doesn't read the timeline's stage yet (the platforms, walls and blast zones newer timelines carry), so the
plain art draws the players over a grid. Once it does, the plain art draws the stage with no change on your side; your
own art gets it in `drawStage`. `brawltomeArt` draws the level from the art store already.

## Install

```sh
npm i @brawltome/replay-viewer @brawltome/api-client
```

React 18.2 or 19 is a peer dependency. The viewer runs in the browser; `@brawltome/api-client` runs on your server.

## Example

Fetch the timeline on your server, where the API key lives, and hand it to the page:

```ts
// server: GET /replays/:id/timeline
import { createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

export async function getReplayTimeline(parseId: string): Promise<Response> {
  const timeline = await brawltome.getTimeline(parseId)

  return Response.json(timeline, { headers: { 'cache-control': 'public, max-age=86400' } })
}
```

Then play it:

```tsx
// browser
import type { ReplayData, ReplayTimeline } from '@brawltome/api-client'
import { ReplayViewer } from '@brawltome/replay-viewer'
import { useEffect, useState } from 'react'

type Props = { parseId: string; players: ReplayData['match']['players'] }

export function MatchReplay({ parseId, players }: Props) {
  const [timeline, setTimeline] = useState<ReplayTimeline>()

  useEffect(() => {
    fetch(`/replays/${parseId}/timeline`)
      .then((response) => response.json())
      .then(setTimeline)
  }, [parseId])

  if (!timeline) {
    return <p>Loading replay</p>
  }

  return (
    <ReplayViewer
      timeline={timeline}
      players={players}
      defaultOverlays={{ inputs: true, trail: true }}
    />
  )
}
```

`players` is `data.match.players` from `getData`, as it is, for names in the HUD and the inputs.

A timeline is a few hundred kilobytes to a few megabytes of JSON. It never changes once parsed, so cache it.

## BrawlTome's art

`brawltomeArt` draws the match with the art BrawlTome drew for it: the legends in their skins, the game's objects and
effects, and the level.

```tsx
import { brawltomeArt, ReplayViewer } from '@brawltome/replay-viewer'
import { useMemo } from 'react'

export function MatchArt({ timeline, manifestUrl, baseUrl }: Props) {
  const art = useMemo(() => brawltomeArt({ manifestUrl, baseUrl }), [manifestUrl, baseUrl])

  return <ReplayViewer timeline={timeline} art={art} />
}
```

`manifestUrl` and `baseUrl` come from the parse's art, `GET /v1/replay-api/parses/{id}/art`. A parse has art when its
file is a BrawlTome match, which every ranked game is. The endpoint answers one of four states:

| State | |
| --- | --- |
| `ready` | the art is drawn and `manifestUrl` and `baseUrl` are there |
| `queued` | it is being drawn. Ask again about once a minute, and show the plain art meanwhile |
| `none` | the match has no art and never will |
| `failed` | drawing it did not work |

`none` and `failed` are final, so stay with the plain art for those. A `queued` or `failed` parse that had art before
still carries the addresses of that older export.

| Option | |
| --- | --- |
| `manifestUrl` | the match's manifest, from the art endpoint |
| `baseUrl` | the art store's root, which every path inside the manifest resolves against |
| `fetch` | your own fetch, for a page that reads the art through a proxy of its own |
| `onProgress` | `{ loaded, total, started }`: bytes in so far, bytes in all, and whether the first seconds can be drawn |
| `onError` | art that fails after the match has started playing, which the viewer's own `onError` never sees |

The first seconds load before the viewer draws the match; the rest arrives while it plays and the viewer draws the
frame again as it does. While a player's art is on its way the viewer waits for it, as it does for any adapter. Once
the rest of the art has arrived or failed, a player still without it is drawn as a plain figure instead, so the match
never waits on art that isn't coming, and an object still without it is left out. A load that fails before the match
starts goes to the viewer's `onError` and it plays with the plain art throughout.

## Your own art

Pass an `ArtAdapter` as `art`. The viewer works out where everything is each frame and calls the adapter to draw it.
Every draw call gets a canvas already in level units (1 = one level unit, y down), saved before the call and restored
after, so a call can change any canvas state it likes.

```ts
interface ArtAdapter {
  preload?(timeline: ReplayTimelineInput, signal: AbortSignal): Promise<void>
  frameCount?(animation: AnimationName, kind: 'player' | 'object'): number | undefined
  drawStage?(ctx: CanvasRenderingContext2D, stage: StageDrawing): void
  drawPlayer(ctx: CanvasRenderingContext2D, player: PlayerDrawing): boolean | void
  drawObject?(ctx: CanvasRenderingContext2D, object: ObjectDrawing): boolean | void
  drawBubble?(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing): void
  drawBubbleCover?(ctx: CanvasRenderingContext2D, bubble: BubbleDrawing): void
  subscribe?(redraw: () => void): () => void
}
```

| Method | Called |
| --- | --- |
| `preload` | once per timeline and adapter. The viewer shows "Loading art" until it resolves and aborts the signal when the timeline or adapter changes. A rejection goes to `onError` and playback goes on |
| `frameCount` | for each animation drawn. With it, a frame past an animation's end holds on the last frame, as the game does |
| `drawStage` | first each frame: the background, the level and its platforms |
| `drawPlayer` | once per player in view, at their feet. Return `false` while their art is still loading: the viewer draws again on the next animation frame and holds the clock for up to 3 seconds |
| `drawObject` | once per game object (thrown weapons, crates, projectiles, pets, effects), behind or in front of the players as the game orders them. Leave it out and objects aren't drawn |
| `drawBubble` | for a player out of view: the circle at the screen's edge. The player is then drawn inside it with `inBubble: true` |
| `drawBubbleCover` | after the player in the bubble, over them: for a frame like the game's own bubble art |
| `subscribe` | once per adapter. For art that loads while the match plays: call `redraw` when more has arrived and the viewer draws the frame again, also while paused. Return a function that stops the calls |

What a player call gets:

| Field | |
| --- | --- |
| `slot`, `color` | the slot and its colour, from the `players` prop or the viewer's palette |
| `animation` | `{ class, name, index, frame }`: the game's animation class and name and the 0-based frame |
| `look` | `{ index, look }` with the skin, colour scheme and weapon skin ids, when the timeline records them |
| `facingRight`, `weapon` | facing, and the held weapon by game name (`Sword`, `Hammer`, … or `Unarmed`) |
| `x`, `y` | the feet, in level units |
| `scale` | screen pixels per level unit on any pixel ratio: `ctx.lineWidth = 2 / scale` is a 2 px line |
| `tint` | the colour the game draws over the art (hit flashes, respawn): each channel times `multiply` plus `add` |
| `state` | damage, stocks, status, move, held buttons, hitstun and the rest, as far as the timeline has them |
| `inBubble`, `step` | drawn in an off-screen bubble; the step shown |

An object call gets `animation`, `file` and `className` (the SWF and animation class it comes from), `matrix` (its own
units to level units: `ctx.transform(...matrix)`), `alpha`, `behind`, `owner` and `ownerColor`. The types carry a
comment on every field.

An adapter that draws sprite sheets:

```ts
import type { ArtAdapter } from '@brawltome/replay-viewer'

type Sheet = { image: HTMLImageElement; frameWidth: number; frameHeight: number; frames: number }

export function spriteArt(baseUrl: string): ArtAdapter {
  const sheets = new Map<string, Sheet>()

  return {
    async preload(timeline, signal) {
      const names = new Set(timeline.animations.map((animation) => animation.name))

      await Promise.all(
        [...names].map(async (name) => {
          const response = await fetch(`${baseUrl}/${name}.json`, { signal })
          const sheet: Omit<Sheet, 'image'> = await response.json()
          const image = new Image()

          image.src = `${baseUrl}/${name}.png`
          await image.decode()
          sheets.set(name, { ...sheet, image })
        }),
      )
    },

    frameCount: (animation) => sheets.get(animation.name)?.frames,

    drawPlayer(ctx, player) {
      const sheet = sheets.get(player.animation.name)

      if (!sheet) {
        return false
      }

      ctx.translate(player.x, player.y)
      ctx.scale(player.facingRight ? 1 : -1, 1)
      ctx.drawImage(
        sheet.image,
        player.animation.frame * sheet.frameWidth, 0, sheet.frameWidth, sheet.frameHeight,
        -sheet.frameWidth / 2, -sheet.frameHeight, sheet.frameWidth, sheet.frameHeight,
      )
    },
  }
}
```

Keep the adapter the same object between renders (create it outside the component or in `useMemo`): a new adapter
runs `preload` again.

To change the plain art's colours, pass options: `plainArt({ background: '#000', grid: false, effects: true })`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `timeline` | `ReplayTimelineInput` | required | what `getTimeline` returns |
| `art` | `ArtAdapter` | `plainArt()` | |
| `players` | `{ slot, name?, color? }[]` | | names for the HUD and inputs, colours for the art |
| `stage` | `StageGeometry` | | the level's camera bounds, platforms and blast zones, if you have them. The timeline's own stage isn't read yet |
| `step`, `defaultStep`, `onStepChange` | `number` | first step | the step shown. A step lasts `timeline.stepMs` ms; between two steps it's fractional |
| `playing`, `defaultPlaying`, `onPlayingChange` | `boolean` | `false` | |
| `speed`, `defaultSpeed`, `onSpeedChange` | `number` | `1` | 0.25 to 2 |
| `loop` | `boolean` | `false` | start again at the end |
| `camera`, `defaultCamera`, `onCameraChange` | `'follow' \| 'stage'` | `'follow'` | follow the players, or show the whole stage |
| `overlays`, `defaultOverlays`, `onOverlaysChange` | `Partial<Overlays>` | `hud`, `hitboxes`, `launches` on | see below |
| `trailSteps` | `number` | `60` | how far back the trail reaches |
| `drawOverlay` | `(ctx, frame) => void` | | draws over everything each frame, in level units |
| `controls` | `boolean` | `true` | the control bar under the stage |
| `keyboard` | `boolean` | `true` | the shortcuts below |
| `aspectRatio` | `number` | `16 / 9` | the stage's width over its height; the width follows the parent. The control bar and the inputs row add height below it |
| `onError` | `(error: Error) => void` | `reportError` | a failed preload or a draw call that throws |
| `className`, `style` | | | on the outer element |

Each value with a `default…` prop can be left to the viewer, or owned by the page: pass the value and its `on…Change`,
and the viewer only moves when the page passes the new value back.

A new `timeline` starts again from its first step, paused. Speed, camera and overlays stay as they were; to start
those over too, give the viewer a key per match: `<ReplayViewer key={parseId} timeline={timeline} />`.

A ref gives the handle: `play()`, `pause()`, `toggle()`, `seek(step)`, `seekTime(ms)`, `stepBy(steps)`, `getStep()`
and `getCanvas()`.

```tsx
const viewer = useRef<ReplayViewerHandle>(null)

<ReplayViewer ref={viewer} timeline={timeline} />
<button onClick={() => viewer.current?.seekTime(83_000)}>Jump to 1:23</button>
```

## Overlays

| Name | Shows |
| --- | --- |
| `hud` | each player's name, damage and stocks, over the top of the stage. Its toggle reads "Damage and stocks" |
| `inputs` | the buttons each player holds and their move, in a row under the control bar |
| `trail` | the last `trailSteps` of each player's path |
| `path` | each player's path through their current stock, from their latest spawn up to the step shown |
| `stun` | a ring on players in hitstun |
| `hitboxes`, `hurtboxes` | attack and body shapes |
| `launches` | the launch angle, the angle after DI, and the stun left |

The control bar shows a toggle for each overlay the timeline has data for. Newer timelines carry `hitboxes`, but the
viewer doesn't read them yet. Hurtboxes and launches aren't in timelines yet; the viewer draws them as soon as they
are, with the shapes in `BoxFrame` and `Launch`.

## Keyboard

The viewer takes keys while focus is inside it, or after it was clicked while nothing else has focus.

| Key | |
| --- | --- |
| Space, K | play or pause |
| ← → or , . | one step back or forward |
| Shift + ← → | one second |
| J, L | five seconds |
| Home, End | start, end |
| [ ] | slower, faster |
| C | follow camera or whole stage |

## Styling

The viewer's elements have `btv-` classes and read these custom properties. Set them on the viewer (through
`className` or `style`) or on any parent:

| Property | Default | |
| --- | --- | --- |
| `--btv-background` | `#0f1012` | behind the stage and controls |
| `--btv-surface` | `rgba(15, 16, 18, 0.78)` | the HUD panels over the stage |
| `--btv-text` | `#e8e9ec` | |
| `--btv-muted` | `#9a9ea8` | stocks, time, labels |
| `--btv-line` | `#2a2d33` | borders |
| `--btv-control`, `--btv-control-hover` | `#1d1f24`, `#272a30` | buttons, selects and the input panels |
| `--btv-held` | `rgba(255, 255, 255, 0.18)` | a held button in the inputs overlay |
| `--btv-focus` | `#8ab4f8` | the focus outline |

```css
.match-page {
  --btv-background: #000;
  --btv-text: #fff;
}
```

## License

MIT

# @brawltome/replay-viewer

A React component that plays a Brawlhalla match back from the [BrawlTome replay API](https://api.brawltome.app/docs),
in the game's own art: the legends in their skins, the objects and effects, and the level. It plays at game speed with
the game's camera, scrubbing, frame steps, speeds from 0.25x to 4x, keyboard shortcuts and overlays.

## Install

```sh
npm i @brawltome/replay-viewer @brawltome/api-client
```

React 18.2 or 19 is a peer dependency. The viewer runs in the browser; `@brawltome/api-client` runs on your server,
where the API key lives.

## Example

Answer one route on your server with `getReplay`:

```ts
// server: GET /replays/:id
import { createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

export const replay = async (id: string) => Response.json(await brawltome.getReplay(id))
```

and point the viewer at it:

```tsx
import { ReplayViewer } from '@brawltome/replay-viewer'

<ReplayViewer src={`/replays/${parseId}`} />
```

`getReplay` throws a `BrawltomeApiError` for an unknown id or a spent rate limit. Answer with its status, so the
viewer says the replay wasn't found, or asks again later:

```ts
import { BrawltomeApiError } from '@brawltome/api-client'

export async function replay(id: string): Promise<Response> {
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

The viewer asks the route again on its own while the replay is read and drawn, and plays it once it is ready. It asks
after 3, 8 and 13 seconds, then every 10 seconds for two minutes and every 30 seconds after that, and stops after ten
minutes with a Try again button. It doesn't ask while the tab is hidden. A route that answers 429, 502, 503 or 504,
or a request that fails once the match is known, is asked again on the same schedule.

A page that has the answer already, from a server render, passes it as `replay`. With `src` too, the viewer asks
`src` again until the replay is ready:

```tsx
<ReplayViewer replay={await brawltome.getReplay(parseId)} src={`/replays/${parseId}`} />
```

## What it shows

The viewer keeps one size in every state, so the page never moves when the replay arrives.

| Answer | Shows |
| --- | --- |
| `parsing` | "Reading replay" |
| `drawing` | who plays, the map and the length, and "Drawing the match. About a minute.", or "Still drawing. Busy right now." after two minutes |
| `ready` | the match, once the art for its first seconds has loaded. A player whose art is still on its way holds the clock |
| `failed` | why, in a line, with who played when that is known |

After ten minutes it shows "Still drawing. Try again later." with Try again. A route that answers 404 shows "Replay
not found." Any other error before the match is known shows "Couldn't load this replay." with Try again. Art that
fails to load shows "Couldn't draw this match." with Try again. Errors go to `onError`.

## Props

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `src` | `string` | | your route that answers with `getReplay(id)` |
| `replay` | `ReplayAnswer` | | that same answer, for a page that has it already |
| `playerColors` | `Record<number, string>` | | a colour per slot (the key is the player's `slot`), over the viewer's own, everywhere a player's colour shows: names, tags, inputs, KO ticks, hitboxes, hurtboxes, launches, stun, paths, trails, bubbles, and the `color` and `ownerColor` an art adapter gets. Give plain colours such as `#3987e5` or `rgb(…)`; `var(…)`, `currentColor`, `light-dark(…)` and values that don't parse keep the viewer's, as do slots left out. A server render can't check a colour, so one the browser rejects renders differently on the server and the client |
| `step`, `defaultStep`, `onStepChange` | `number` | first step | the step shown. A step lasts 16 ms; between two steps it's fractional |
| `playing`, `defaultPlaying`, `onPlayingChange` | `boolean` | `false` | |
| `speed`, `defaultSpeed`, `onSpeedChange` | `number` | `1` | 0.25 to 4 |
| `loop` | `boolean` | `false` | start again at the end |
| `camera`, `defaultCamera`, `onCameraChange` | `'game' \| 'stage'` | `'game'` | the game's own camera, or the whole stage |
| `overlays`, `defaultOverlays`, `onOverlaysChange` | `Partial<Overlays>` | `hud` on | see below |
| `trailSteps` | `number` | `60` | how far back the trail reaches |
| `drawOverlay` | `(ctx, frame) => void` | | draws over everything each frame, in level units |
| `markers` | `ReplayMarker[]` | | moments to mark on the track: `{ id, step, color?, label? }`, each with its own `id`. Markers outside the match, and a second one with the same `id`, are left out. N and P move between them instead of the KOs, also with `controls` off |
| `activeMarker` | `string` | | the id of the marker to draw stronger, such as the moment the page is showing |
| `onMarkerSelect` | `(id: string) => void` | | a marker picked on the track or with N and P, after the viewer moved to its step, or asked to through `onStepChange` when the page owns the step |
| `controls` | `boolean` | `true` | the control bar under the stage, the play button over it and click to play |
| `keyboard` | `boolean` | `true` | the shortcuts below |
| `aspectRatio` | `number` | `16 / 9` | the stage's width over its height; the width follows the parent. The control bar adds 48 px below it, and `children` their own height |
| `onSeek` | `(step: number) => void` | | a seek the viewer's own controls or keys made: the track, a key, a marker, play at the end starting again. With the step it moved to, or asked for through `onStepChange` when the page owns the step, and before `onMarkerSelect`. Not the clock, nor the handle's calls |
| `onError` | `(error: Error) => void` | `reportError` | a route that fails, art that fails to load, or a draw call that throws |
| `children` | `ReactNode` | | the page's own content, under the control bar inside the viewer, so it goes fullscreen with it. In fullscreen the stage shrinks to leave room for it, and content taller than 40% of the screen scrolls. It mounts again when the viewer changes state (waiting, playing, failed, Try again, a new `src`), so keep state that must last in the page |
| `className`, `style` | | | on the outer element |

Each value with a `default…` prop can be left to the viewer, or owned by the page: pass the value and its `on…Change`,
and the viewer only moves when the page passes the new value back.

A new `src` starts over: the first step, paused, with the default speed, camera and overlays. To keep a viewer's
speed, camera or overlays from one match to the next, control them with their `on…Change` props.

A ref gives the handle once the replay is ready to play, and `null` before: `play()`, `pause()`, `toggle()`,
`seek(step)`, `seekTime(ms)`, `stepBy(steps)`, `playTo(step, options)`, `getStep()` and `getCanvas()`. It stays the same
object until the ref is given `null`, so a page can keep it in state.

`playTo` plays a moment and stops on it: from `options.from` (else the step shown) to `step`, where it pauses exactly,
with the last `options.slowMs` of match time at 0.3 of the speed. Both steps are clamped to the match, and `loop` waits
until it is there. It resolves `'arrived'` on the step, or `'interrupted'` when a seek, a pause, a frame step, another
`playTo`, a new replay or the viewer going away comes first; so does a `step` or `playing` the page owns and moves by
itself (the step passed back through `Math.round` counts as the viewer's). Playing on or changing the speed
keeps it going. A step behind where it starts is landed on at once. A `NaN` step moves nothing and resolves
`'interrupted'`, ending a `playTo` already running.

```tsx
const viewer = useRef<ReplayViewerHandle>(null)

<ReplayViewer ref={viewer} src={src} />
<button onClick={() => viewer.current?.seekTime(83_000)}>Jump to 1:23</button>
<button onClick={() => viewer.current?.playTo(knockoutStep, { from: knockoutStep - 125, slowMs: 400 })}>Watch the KO</button>
```

## Overlays

| Name | Shows |
| --- | --- |
| `hud` | a tag over each player: name, damage in the game's colours, and stocks left in their own colour. Its toggle reads "Damage and stocks" |
| `inputs` | the buttons each player holds and their move, along the bottom of the stage |
| `trail` | the last `trailSteps` of each player's path |
| `path` | each player's path through their current stock, from their latest spawn up to the step shown. Its toggle reads "Stock path" |
| `stun` | a ring round players in the stun of their last launch, running down as the stun does. For a replay without launches, a dashed ring while a player is in hitstun |
| `hitboxes` | each attack's hit shapes while they are out, in the attacker's colour |
| `stage` | the collision lines, soft platforms dashed, and the blast zones: solid where a player in hitstun is knocked out, faint and dashed where one who isn't is. With it on, the whole-stage camera widens to the blast zones. Its toggle reads "Collision and blast zones" |
| `hurtboxes` | the capsule the game tests hits against, at the steps it tested the player, mostly while a move is near them |
| `launches` | through the stun, an arrow from where the player was hit, the way the hit sends them, longer the stronger it is, in the player's colour; a faint one for the angle before DI when DI turned it. Its toggle reads "Launch and DI" |

The View menu in the control bar shows a toggle for each overlay the replay has data for, with the camera, and the
speed when the viewer is narrow. Replays carry the moves each player started (`casts`), but the viewer doesn't draw
them yet.

## Keyboard

The viewer takes keys while focus is inside it, except while typing into a field, or after it was clicked while nothing
else has focus. A click on the stage plays or pauses, unless `controls` is off. The track marks each KO in the colour
of the player knocked out, and the page's markers above it; with the track focused, the arrow keys move a second and
Page Up and Page Down ten, even with `keyboard` off. Inside `children`, a field, a range, a radio and any key the
content calls `preventDefault` on keep the key; a key the page blocks on the document or the window still reaches the
viewer, unless React renders into the document itself.

| Key | |
| --- | --- |
| Space, K | play or pause |
| ← → or , . | one step back or forward |
| Shift + ← → | one second |
| J, L | five seconds |
| Home, End | start, end |
| N, P | two seconds before the next or previous KO. P again within a second goes one further back. With `markers`, the next or previous marker, the same way |
| [ ] | slower, faster |
| C | game camera or whole stage |
| F | fullscreen |

## Styling

The viewer takes the page's font and reads these custom properties. Set them on the viewer (through `className` or
`style`) or on any parent. Its elements have `btv-` classes for anything more:

| Property | Default | |
| --- | --- | --- |
| `--btv-background` | `#0f1012` | behind the stage and controls |
| `--btv-surface` | `rgba(15, 16, 18, 0.78)` | the play button and input panels over the stage |
| `--btv-text` | `#e8e9ec` | |
| `--btv-muted` | `#9a9ea8` | the total time, labels |
| `--btv-line` | `#2a2d33` | borders |
| `--btv-control`, `--btv-control-hover` | `#1d1f24`, `#272a30` | the View menu, and buttons under the pointer |
| `--btv-accent` | `#e8e9ec` | the played part of the track, and ticked boxes |
| `--btv-radius` | `6px` | the viewer's corners |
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

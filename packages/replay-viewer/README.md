# @brawltome/replay-viewer

A React component that plays a Brawlhalla match back, in the game's own art.
[Try it in the docs](https://api.brawltome.app/docs/replay-viewer).

It reads the match from the [BrawlTome replay API](https://api.brawltome.app/docs) and has the game's camera,
scrubbing, speeds from 0.25x to 4x and [overlays](#overlays).

![A ranked 1v1 in the viewer: Teros hits Volkov with an axe, over the control bar](https://api.brawltome.app/docs/stills/viewer.webp)

## Install

```sh
npm i @brawltome/replay-viewer @brawltome/api-client
```

React 18.2 or 19 is a peer dependency. The viewer runs in the browser; `@brawltome/api-client` runs on your server,
where the API key lives.

## Example

Answer one route on your server with `getReplay`, passing the status of a `BrawltomeApiError` on:

```ts
// server: GET /replays/:id
import { BrawltomeApiError, createClient } from '@brawltome/api-client'

const brawltome = createClient({ key: process.env.BRAWLTOME_KEY! })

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

and point the viewer at it:

```tsx
import { ReplayViewer } from '@brawltome/replay-viewer'

<ReplayViewer src={`/replays/${parseId}`} />
```

### Asking again

Until the replay is ready the viewer asks the route again, for up to ten minutes and only while the tab is visible:
after 3, 8 and 13 seconds, every 10 seconds for two minutes, then every 30. A 429, 502, 503 or 504, or a request that
fails after a `parsing` or `drawing` answer, is asked again on the same schedule.

A server-rendered page passes the answer it has as `replay`. With `src` too, the viewer asks `src` until the replay
is ready:

```tsx
<ReplayViewer replay={await brawltome.getReplay(parseId)} src={`/replays/${parseId}`} />
```

## What it shows

| `parsing` | `drawing` | `failed` |
| --- | --- | --- |
| ![The line "Reading replay" in the bar, under an empty stage](https://api.brawltome.app/docs/stills/parsing.webp) | ![The map, length and players, over "Drawing the match"](https://api.brawltome.app/docs/stills/drawing.webp) | ![The map, length and players, over "Couldn't draw this match."](https://api.brawltome.app/docs/stills/failed.webp) |
| the file is being read | the art is being made | why, with the players when known |

A line that is usually gone within a moment, "Loading replay" and "Reading replay", shows only after 0.7 seconds, or two
when who plays is there already. A match that is drawn for more than two minutes says it is busy, and after ten that it
is still in line. After ten minutes of `parsing` or `drawing` the viewer shows Try again. It keeps one size in every
state but one: a `failed` answer with nothing to try again, given from the start, is half as high and has no control
bar.

A `failed` answer for `art-failed` or `no-art` that carries a `timeline` plays right away, each player a tile in their
colour. A `drawing` one does so once it has taken two minutes. `getReplay` sends the timeline with `ready` only, so this
is for a page that adds its own.

| Answer | Shows |
| --- | --- |
| `ready` | who plays, over the map, with a play button whose rim fills as the art loads. The match opens once its first seconds can be drawn whole. Play can be pressed before that, and the match then starts by itself. When nothing has arrived for twelve seconds it opens as a match without art does |
| a 404 from the route | "Replay not found." |
| another error before any answer | a line and Try again |
| art that is still being drawn | the same, with the rim turning, as nobody knows how long it takes. After two minutes the match plays without its art |
| a match without art | the match, each player a tile in their colour on the level. The tile points the way they face, fades while they dodge and is thrown back when they are hit, and a move's reach is drawn under it. Art that comes after all takes over in place, at the same step |
| art that fails to load | the same tiles, with Try again in the control bar |
| a map that fails to load, or some of its images | the match without them once its art is there, with Try again in the control bar |
| a map whose background moves in the game (light, smoke, water) | the same movement, on the step the game has it. It is a still picture until that art has loaded or when it fails, with more than four players, as in the game, and for a visitor who asked their system for less motion |

### Pictures of your own

The match's art brings each player's head, in the skin and colours they play. The viewer shows it in the corner and in
the KO line by itself, standing out over its disc as in the game. A match drawn before the art had heads has none until
it is drawn again.

The API's answer has no other pictures. A page that passes `replay` can add its own to its `match`, and the viewer shows
them until the match opens and in a match whose art never comes:

```ts
const match = {
  ...answer.match,
  mapPictureUrl: '/maps/shadowscar-landing.webp',
  weaponPictureUrls: { Sword: '/weapons/sword.svg', RocketLance: '/weapons/lance.svg' },
  players: answer.match.players.map((player) => ({ ...player, tilePictureUrl: legends[player.legendDisplayName] })),
}

<ReplayViewer replay={{ ...answer, match }} />
```

| Field | |
| --- | --- |
| `players[].tilePictureUrl` | the legend's picture in the player's tile, whose top is cut square. The corner and the KO line show it cut round for a player whose head the art doesn't have. With neither they are the player's colour |
| `players[].portraitUrl` | a picture for the corner and the KO line instead of the player's head, cut round. The tile shows it too, unless it has a `tilePictureUrl` |
| `players[].score` | the points the player ended a timed match with. The corner counts up to them during the match by the rules since patch 9.08, where the stocks stand in any other. A match that went by other rules shows them at its end only |
| `mapPictureUrl` | the map's background, under the players when the level's own art can't be read, and behind who plays while the replay can't play yet |
| `weaponPictureUrls` | a picture for each weapon by its game name (`Sword`, `Hammer`, `RocketLance`, `Pistol`, `Fists` and so on). A tile then holds the weapon its player carries, and a weapon on the level shows as its picture |

A picture that fails to load is left out, and the match plays without it. Pictures on another origin need CORS
headers, as the viewer fetches them itself.

A page with a content security policy allows both `https://api.brawltome.app` and `https://art.brawltome.app` in
`connect-src`, for the art, and in `img-src`, for the heads: the API sends the browser on to the art's host for files
that matches share. Without them in `img-src` the corner falls back as above.

## Props

### Source

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `src` | `string` | | your route that answers with `getReplay(id)` |
| `replay` | `ReplayAnswer` | | that same answer, for a page that has it already |
| `onRetry` | `() => void` | | for a page that passes `replay` and can get it again: a `failed` answer without a `timeline` then shows Try again, which calls this |
| `onError` | `(error: Error) => void` | `reportError` | a route that fails, art that fails to load, a video that can't be saved, or a draw call that throws |
| `onArtStateChange` | `(state) => void` | | `'loading'`, `'ready'` or `'failed'`: whether the match's art is there. `'loading'` again after "Try again" |
| `soundLibraryUrl` | `string` | | the folder of the game's sound library, on your own host. With it, a match whose timeline has `sounds` plays with sound, and gets a sound button in the bar, or in the View menu where the bar is too narrow. Nothing loads before play, there is no sound with `controls` off, and what a visitor picks is kept in their browser |

### Playback

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `step`, `defaultStep`, `onStepChange` | `number` | first step | the step shown, 16 ms each; fractional between two |
| `playing`, `defaultPlaying`, `onPlayingChange` | `boolean` | `false` | whether the match plays |
| `speed`, `defaultSpeed`, `onSpeedChange` | `number` | `1` | 0.25 to 4 |
| `loop` | `boolean` | `false` | start again at the end |
| `onSeek` | `(step: number) => void` | | a seek from the viewer's own controls, keys or markers, or play starting over at the end, but not playback or the handle's calls. Before `onMarkerSelect` |

To own a value that has a `default…` prop, pass it with its `on…Change`: the viewer then only moves when the page
passes the new value back. With `step` owned, `onSeek` and `onMarkerSelect` fire once the viewer has asked through
`onStepChange`. A new `src` starts over (first step, paused, default speed, camera and overlays) unless the page owns
them.

### View

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `camera`, `defaultCamera`, `onCameraChange` | `'game' \| 'stage'` | `'game'` | the game's own camera, or the whole stage |
| `overlays`, `defaultOverlays`, `onOverlaysChange` | `Partial<Overlays>` | `hud` on | see [Overlays](#overlays) |
| `trailSteps` | `number` | `60` | how far back the trail reaches |
| `drawOverlay` | `(ctx, frame) => void` | | draws over everything each frame, in level units. `frame.drawPlayer(slot, step, { opacity, hasTint })` draws a player as they were at any step |
| `overlaySwitch` | `{ label, defaultOn?, onChange? }` | | gives `drawOverlay` a switch in the View menu, under `label`, and `onChange` hears when it is switched. It starts off unless `defaultOn` is `true`, and with `controls` off it stays as it starts. Without this prop `drawOverlay` always draws |
| `playerColors` | `Record<number, string>` | | a plain colour per `slot`, such as `#3987e5` or `rgb(…)`. `var(…)`, `currentColor`, `light-dark(…)` and values that don't parse keep the viewer's. A server render can't check a colour, so one the browser rejects differs between the server and the client |
| `aspectRatio` | `number` | `16 / 9` | stage width over height; the width follows the parent. The control bar adds 48 px, and `children` their own height |

### Markers

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `markers` | `ReplayMarker[]` | | `{ id, step, color?, label? }` to mark on the track. One outside the match or with an `id` already used is left out. N and P move between markers instead of KOs, also with `controls` off |
| `activeMarker` | `string` | | the marker to draw stronger, by `id` |
| `onMarkerSelect` | `(id: string) => void` | | a marker picked on the track or with N and P, after the move to its step |

### Around it

| Prop | Type | Default | |
| --- | --- | --- | --- |
| `controls` | `boolean` | `true` | the control bar, the play button over the stage and click to play |
| `skip` | `ReplaySkip \| false` | KOs, or `markers` | what the two buttons after play and N and P go to, for a page with stops of its own: `{ previousLabel, nextLabel, hasPrevious, hasNext, onSkip }`. `onSkip(-1)` goes back and `onSkip(1)` on. `false` leaves the buttons out |
| `track` | `boolean \| ReactElement` | `true` | the seek line in the control bar; `false` for a page with a timeline of its own in `children`, or an element to stand in its place. On a stage of 560 px or less that element is the stage's bottom edge |
| `keyboard` | `boolean` | `true` | the [shortcuts](#keyboard) |
| `onClipChange` | `(clip: ReplayClip \| null) => void` | | the [clip](#saving-a-video) being picked, `{ fromStep, toStep }`, each time it moves. `null` once it is saved or cancelled |
| `replayFile` | `{ href: string; fileName: string }` | | the match's own `.replay` file, one more row in the [Save menu](#saving-a-video) |
| `momentLink` | `(timeMs: number) => string` | | the address that opens the match at a time, in whole ms from its first step: a row in the [Save menu](#saving-a-video) copies the one to the moment shown |
| `children` | `ReactNode` | | the page's own content, under the control bar. In [fullscreen](#fullscreen) it lies over the stage with the bar, and scrolls past 40% of the screen. It mounts again when the viewer changes state, so keep state that must last in the page |
| `className` | `string` | | on the outer element |
| `style` | `CSSProperties` | | on the outer element |

## Handle

A ref gives the handle once the replay is ready to play, and `null` before. It stays the same object until the ref is
given `null`, so a page can keep it in state.

| Call | |
| --- | --- |
| `play()`, `pause()`, `toggle()` | start, stop, or whichever it isn't doing |
| `seek(step)` | go to a step |
| `seekTime(ms)` | go to a time from the match's first step |
| `stepBy(steps)` | go some whole steps forward, or back when negative, and pause |
| `playTo(step, options)` | play up to a step and pause on it |
| `getStep()` | the step shown |
| `getCanvas()` | the canvas the match is drawn on, without the `hud`, `knockouts` and `inputs` that lie over it |
| `drawStill(canvas, options)` | [draw a moment](#pictures-of-a-moment) on a canvas of the page's own |
| `setClip(clip)` | move the [clip](#saving-a-video) being picked, kept inside the match and at least a second long. Returns the clip as it is then, or `null` while none is picked |
| `makeVideo(options?)` | an mp4 of the match or a clip as a `Blob`, see [saving a video](#saving-a-video) |

```tsx
const viewer = useRef<ReplayViewerHandle>(null)
const watchKnockout = () =>
  viewer.current?.playTo(knockoutStep - 1, { from: knockoutStep - 125, slowMs: 400 })

<ReplayViewer ref={viewer} src={src} />
<button onClick={() => viewer.current?.seekTime(83_000)}>Jump to 1:23</button>
<button onClick={watchKnockout}>Watch the KO</button>
```

`playTo` plays from `options.from` (else the step shown) to `step` and pauses exactly on it, with the last
`options.slowMs` of match time at 0.3 of the speed. Both steps are clamped to the match, and `loop` waits until it
is there. A step behind where it starts is landed on at once.

A knocked out player isn't drawn from the step of the KO, so stop a step before it to keep them in the picture.

It resolves `'arrived'` on the step, or `'interrupted'` when one of these comes first:

- a seek, a pause, a frame step, another `playTo`, a new replay or the viewer going away;
- a `step` or `playing` the page owns and moves by itself. The step passed back through `Math.round` counts as
  the viewer's;
- a `NaN` step, which moves nothing and also ends a `playTo` already running.

Playing on or changing the speed keeps it going.

### Pictures of a moment

`drawStill` draws a step of the match on another canvas, for a list of moments or a preview under the pointer. The
replay itself stays where it is. Size the canvas first; the view is cut to its shape.

```ts
const isWhole = viewer.current?.drawStill(canvas, { step: 3591, view: { x: 0, y: 0, width: 1600, height: 900 } })
```

It returns `false` while some of what it shows is still loading, the art or a picture of your own, so draw it again a
little later. It stays `false` while the canvas has no size. A match whose art failed to load, which
`onArtStateChange` tells, is drawn with its players as tiles and returns `true`.

| Option | |
| --- | --- |
| `step` | the step to draw |
| `view` | the part of the level to show, in level units. Without it, what the game's camera showed |
| `showPlayers: false` | the stage alone, for a `drawOverlay` that places the players itself |
| `showBubbles` | `false` for no bubble at the edge for a player out of view, or the slots of the only players who get one |
| `drawOverlay` | as on the viewer, for this picture |
| `showOverlays: true` | what the View menu has on is drawn over it as on the stage, your `drawOverlay` too. Damage and stocks, KOs and inputs lie over the stage and stay out. Draw a picture that stands still again after `onOverlaysChange` and the `onChange` of `overlaySwitch` |
| `isMoving: true` | a frame of a clip you play yourself: a slow map or portrait no longer returns `false`, only the match's art does |

## Saving a video

The Save menu in the bar makes an mp4, of the whole match or of a clip, each with a picture of what it saves. The clip
is the KO that is being watched or was just seen, and else the last ten seconds. Once it is picked it plays over and
over, and the seek line shows only the part of the match round it. It is dragged there by either end or as a whole, or
moved with a press beside it. Escape lets go of it, and the replay goes back to where it was. The video is made in the
visitor's browser and downloaded there, so it costs you nothing and is never uploaded.

It is 1280 × 720 at 60 frames a second and shows what the viewer shows: the camera, the overlays and your
`drawOverlay`. It has no sound. A clip of ten seconds is about 5 MB. One of up to 57 seconds is made to fit in 20 MB,
which Discord takes without Nitro. A longer one gets the best picture again and is kept under 100 MB, the most Discord
plays. A video that reaches the end of the match stays there for two seconds.

The menu isn't there in a browser that can't make H.264 video, or before the match's art has loaded. To leave it out,
hide `.btv-save`.

A page that has the match's own `.replay` file can offer it in the same menu. That row is there while the match loads
and in every browser, but not for a replay that failed:

```tsx
<ReplayViewer src={src} replayFile={{ href: '/files/123.replay', fileName: '123.replay' }} />
```

With `momentLink` the menu also copies a link to the moment shown. Your page reads the time from its address and starts
there, with `defaultStep` or the handle's `seekTime`:

```tsx
<ReplayViewer src={src} momentLink={(timeMs) => `https://example.com/replays/123?t=${timeMs / 1000}`} />
```

`makeVideo` on the [handle](#handle) gives your page the video itself, for a button of your own or to send it somewhere.
Nothing is downloaded, and it works with `controls={false}`:

```tsx
import { canMakeVideo } from '@brawltome/replay-viewer'

if (await canMakeVideo()) {
  const video = await viewer.current?.makeVideo({
    clip: { fromStep: 3000, toStep: 3625 },
    onProgress: (percent) => setPercent(percent),
    signal: controller.signal,
  })
}
```

| Option | |
| --- | --- |
| `clip` | the steps to save, kept inside the match and at least a second long. The whole match without it |
| `maxBytes` | the most the file may be, such as `20_000_000`. A long video in a small file gets blocky, and one that can't be made this small rejects |
| `onProgress` | the percent that is done, each time it goes up. It starts over when the video came out too big and is made again |
| `signal` | stops it, and the promise rejects with the signal's reason |

It rejects before the match's art has loaded, when that art is loaded again, when the viewer goes or gets another replay,
and where `canMakeVideo` is `false`. How long it takes depends on the visitor's graphics chip and browser.

A `track` of your page's own gets the same frame over it, and is made wider while a clip is picked, so place what lies on
it in percent. A page without one (`track={false}`) shows the clip on a timeline of its own: `onClipChange` tells it the
clip while one is picked, and `setClip` on the [handle](#handle) moves it.

```tsx
const viewer = useRef<ReplayViewerHandle>(null)
const [clip, setClip] = useState<ReplayClip | null>(null)

<ReplayViewer ref={viewer} src={src} track={false} onClipChange={setClip}>
  <Timeline clip={clip} onClipMove={(moved) => viewer.current?.setClip(moved)} />
</ReplayViewer>
```

## Overlays

Only `hud` is on at first. A page picks its own with `defaultOverlays`, such as
`{ hud: false }` for a clean stage or `{ names: true, knockouts: true, shake: true, sidekicks: true }` for all a replay
in the game shows.

| `hud` | `names` | `knockouts` |
| --- | --- | --- |
| ![Volkov and Teros in the corner, with their damage and stocks](https://api.brawltome.app/docs/stills/hud.webp) | ![ALP and BRA over the two players](https://api.brawltome.app/docs/stills/names.webp) | ![Alpha knocked out Bravo, over the stage](https://api.brawltome.app/docs/stills/knockouts.webp) |
| each player's [head](#pictures-of-your-own), damage and stocks, a row for each team. On a stage of 560 px or less everyone is in one row, with the damage as the arc's colour alone. A player who is out of the match has the face of a KO, as in the game. It lies over the canvas | the first three letters after the clan tag, as the game picks them: only A to Z and 0 to 9. The whole name shows while [Tab is held](#keyboard). They grow and shrink with the camera | who knocked out whom, for three seconds, with the same short names. A player who falls out alone gets no line |

`shake` moves the level on a hard hit and on a KO, as the game's screen does, while the backdrop stays. Only the game
camera shakes, and never for a visitor who asked their system for less motion.

`sidekicks` shows each player's sidekick, in the skin they play with: it flies about near the top of the stage, comes for
them after a KO and carries them back in. The match's art has to have it, so a match drawn before shows none until it is
drawn again. A replay doesn't hold where one waits, as the game picks that at random, so it isn't the same spot as in
the match.

| `inputs` | `trail` |
| --- | --- |
| ![Each player's move and held buttons in a bar along the bottom](https://api.brawltome.app/docs/stills/inputs.webp) | ![A line behind each player, in their colour](https://api.brawltome.app/docs/stills/trail.webp) |
| the buttons each player holds and their move | the last `trailSteps` of each path |

| `hitboxes` | `hurtboxes` | `launches` |
| --- | --- | --- |
| ![Circles along the swing of an axe](https://api.brawltome.app/docs/stills/hitboxes.webp) | ![A capsule around the player who is hit](https://api.brawltome.app/docs/stills/hurtboxes.webp) | ![An arrow from the hit through the launched player](https://api.brawltome.app/docs/stills/launches.webp) |
| each attack's hit shapes, in the attacker's colour | the capsule hits are tested against, at the steps the game tested it | through the stun, the launch, longer the stronger it is, and a faint arrow for the angle before DI |

| `stun` | `path` | `stage` |
| --- | --- | --- |
| ![A ring around the launched player, partly run down](https://api.brawltome.app/docs/stills/stun.webp) | ![Lines over the stage where both players went](https://api.brawltome.app/docs/stills/path.webp) | ![The whole stage with its collision lines and blast zones](https://api.brawltome.app/docs/stills/stage.webp) |
| the stun left after a launch. Without launches in the replay, a dashed ring during hitstun | each path this stock, up to the step shown | collision lines, soft platforms dashed, and blast zones: solid for a player in hitstun, faint and dashed for one who isn't. Widens the whole-stage camera to the blast zones |

The View menu has a picture of the match for each overlay the replay has data for, which turns it on and off. The viewer doesn't draw `casts` yet.

## Keyboard

Keys work while focus is inside the viewer, except while typing into a field, or after a click on it while nothing
else has focus. The track marks each KO in the colour of the player knocked out. With the track focused, the arrow
keys move a second and Page Up and Page Down ten, even with `keyboard` off.

Tab only shows names after a click in the viewer, and only while the `names` overlay is on. For anyone who gets to
the viewer by Tab it keeps moving the focus. After a click, Escape or Shift + Tab gives it back, and so does a click
on a form control inside `children` or a `track` of the page's own, or a switch to another window.

Inside those two, a field, a range, a radio and any key the content calls `preventDefault` on keep the key. A key
the page blocks on the document or the window still reaches the viewer, unless React renders into the document
itself.

| Key | |
| --- | --- |
| Space, K | play or pause |
| ← → or , . | one step back or forward |
| Shift + ← → | one second |
| J, L | five seconds |
| Home, End | start, end |
| N, P | two seconds before the next or previous KO, or to the next or previous marker with `markers`. P again within a second goes one further back. The two buttons after play do the same |
| [ ] | slower, faster |
| C | game camera or whole stage |
| Tab, held | the whole `names`, as in the game |
| M | sound on or off |
| F | fullscreen |

## Fullscreen

The stage fills the screen, whatever its shape: a wider or taller screen shows more of the level. The control bar and
the page's `children` lie over its bottom edge, which fades into `--btv-background`. While the match plays they go after
2.5 seconds without a movement, a press, a scroll or a key, and the pointer goes with them. On a touch screen the first
tap only brings them back.

## Styling

The viewer takes the page's font and reads these custom properties, set on it or on any parent. Its elements have
`btv-` classes for anything more.

| Property | Default | |
| --- | --- | --- |
| `--btv-background` | `#0f1012` | behind the stage and controls. Fullscreen fades its bar into it, so give it a solid colour |
| `--btv-surface` | `rgba(15, 16, 18, 0.78)` | the play button and input panels over the stage |
| `--btv-text` | `#e8e9ec` | |
| `--btv-muted` | `#9a9ea8` | the total time, labels, and the bar's buttons at rest |
| `--btv-line` | `#2a2d33` | borders |
| `--btv-control`, `--btv-control-hover` | `#1d1f24`, `#272a30` | the menus over the bar, and buttons under the pointer |
| `--btv-accent` | `#e8e9ec` | the played part of the track, the ring around what is on in the View menu, and the volume |
| `--btv-radius` | `6px` | the viewer's corners |
| `--btv-held` | `rgba(255, 255, 255, 0.18)` | a held button in the inputs overlay |
| `--btv-focus` | `#8ab4f8` | the focus outline |

## Updating from 0.13

- The View menu shows pictures. Its classes `btv-toggle`, `btv-toggles` and `btv-check` are gone, for `btv-tile`,
  `btv-tiles` and `btv-tile-picture`.
- The menu calls `hud` "Damage" and `names` "Names".
- With `soundLibraryUrl` a match plays with its sound.

## Updating from 0.12

- The bar has a Save menu that makes an mp4 of the match or a clip, where the visitor's browser can. It shows by
  itself; hide `.btv-save` to leave it out.

## Updating from 0.11

- Damage and stocks moved from over the players to the corner. A player's head shows there once the match's art has it,
  and their colour until then, or a [picture of the page's own](#pictures-of-your-own).
- Names over the players are an overlay of their own, off until you turn them on. Without heads or pictures, `names` is
  what tells who is who: `defaultOverlays={{ names: true }}`.
- The KO line is new, and off until you turn on `knockouts`.
- A picture from `getCanvas()` no longer has damage and stocks in it.
- The [screen shake](#overlays) is new, and off until you turn on `shake`.
- So are the [sidekicks](#overlays), with `sidekicks`.
- With `names` on, holding [Tab](#keyboard) after a click in the viewer shows the whole names.
- Companions and gadgets have a shadow, and companions take on the colour of the level, as in the game.
- `OverlayName` has four more members, `names`, `knockouts`, `shake` and `sidekicks`, for code that lists them all.

## License

MIT

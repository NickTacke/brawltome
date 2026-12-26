# @brawltome/replay-art

Draws a match replay on a 2D canvas: the real legends in their skins, the game's camera, the colours the game tints
players with, and the bubble for a player out of view. It runs in the browser and has no Node APIs.

It draws what the replay export (brawlhalla-anims, run on the replay worker) writes for a match: a manifest and
animation packs per match, and art matches share (`art/`, `sheets/`, `maps/`, `sets/`). The timeline it reads is the
match's bh-native replay line.

## Use

```ts
import {
  cameraAt,
  cameraOptions,
  cameraTrack,
  drawObject,
  drawOrderAt,
  drawPlayer,
  loadReplay,
  objectsAt,
  poseAt,
  viewToCanvas,
} from '@brawltome/replay-art'

// resolves once the match's first seconds can be drawn whole; the rest keeps loading
const replay = await loadReplay(manifestUrl, { baseUrl: 'https://art.example/', onProgress })
const camera = cameraTrack(line.timeline, replay.manifest.cameraBounds, cameraOptions(replay.manifest))

// each animation frame, at a step (fractional between steps):
const levelToCanvas = viewToCanvas(cameraAt(camera, step), canvas.width, canvas.height)
const objects = replay.objects ? objectsAt(line.timeline, step, (i) => replay.objects.animations.frameCount(i)) : []

for (const { slot, object } of drawOrderAt(line.timeline, step, objects)) {
  if (object) {
    drawObject(ctx, replay, object, levelToCanvas)
    continue
  }

  const player = replay.players.get(String(slot))
  const pose = player && poseAt(line.timeline, slot, step, (i) => player.animations.frameCount(i))

  if (pose) drawPlayer(ctx, replay, player, pose, levelToCanvas)
}
```

- `loadReplay(manifestUrl, { baseUrl, ahead?, onProgress?, onPortraits?, fetch?, signal? })` fetches the manifest, then every art group's
  piece table, the first seconds' animation packs and the sheets they draw from, and resolves with the `Replay`. Every path
  in the manifest is resolved against `baseUrl`, where the match's art is served (a file there may
  redirect to another host), not against the manifest's URL;
  `replay.assetUrl(path)` resolves one the same way (the map's `layout`, the `background`). In the background it
  fetches the other packs, then every sheet in `sheetOrder`, four at a time. `replay.loaded` settles when everything
  is in. It reads manifests and art groups of format 3 and 4, and rejects any other format, or a format 4
  file of the wrong shape, saying what's wrong. Abort `signal` when the page leaves the match or opens another: every
  download stops, `loadReplay` rejects if it hasn't resolved yet, and `replay.loaded` rejects with the signal's reason
  (an `AbortError`), so catch it or ignore that error.
- `ahead` names more animations to have ready before `loadReplay` resolves, by player: a page that knows the match can
  ask for what its first seconds really show, so it never catches up with what is still loading.
- `onProgress` is told the bytes so far and in all, whether the first seconds can be drawn (`started`), and how much of
  what they need is there (`startShare`, 0 to 1, which never goes down).
- `onPortraits` is told once, as soon as the manifest is there, of each player's head by slot: the address of the picture
  and its place in diameters of the disc behind it, from the disc's top left corner, with the `ko` and `victory` faces it
  has. A head that isn't whole is left out, and an export from before the heads has none. The page shows the pictures
  itself, so the loader never fetches them.
- A bone shows the piece its row in an art group gives the sprite frame. Past the end of the row, a format 4 group
  shows the row's last piece, as the game shows a symbol's last frame, and a format 3 group shows none.
- `drawPlayer` and `drawObject` draw a player or an object whole or not at all: while a piece of the frame hasn't
  loaded they draw nothing, return `false`, and move the sheets that frame needs to the front of what's left to load.
  A page that pauses while they return `false` never shows a half-loaded legend.
- A piece drawn at less than half its size comes from a copy of its sheet at a half, a quarter or an eighth, made the
  first time it's needed. The browser would skip pixels there and break up the outlines. In a copy every piece has room
  of its own, so none takes on its neighbour's edge. The copies stay in memory as long as their sheet does, and add
  about a third to its size.
- Most skins look the same on both sides. For a player whose skin or weapon skin doesn't, the manifest names one more
  art group (`sides`), with what a bone shows while they face right or left, where that isn't what their other groups
  have. `drawPlayer` picks by the pose's `facingRight`. The loader fetches the sides whole before `loadReplay` resolves:
  they're small, up to about 250 kB. An export from before the sides has none, and such a player is drawn as if both
  were the same, as they are when any of the sides' files fails to load.
- A sidekick with a torso for both sides, which only R2D2 has, has the other one in its own art group, named by the way
  it's seen. `drawObject` picks by the pose's matrix: one that mirrors the object faces left.
- `isReady(replay, player, animationIndex)` says whether an animation can be drawn at every frame the match shows,
  facing either way.
- `poseAt(timeline, slot, step, frameCount?)` is a player's animation frame, position, facing, weapon and tint at a
  step; `objectsAt(timeline, step, frameCount?)` lists the objects drawn then.
- `drawOrderAt(timeline, step, objects)` is those objects and the players in the order to draw them, as an effect can lie
  between two players.
- `cameraTrack(timeline, bounds, options)` plays the game's camera over the match; `cameraAt(track, step)` is its
  rectangle at a step, eased in time between the frames the game drew, and `viewToCanvas(rect, width, height)` the
  matrix that shows it on a canvas. A track is for one frame rate and one playback speed: pass `fps` and `speed` as
  the core's [camera notes](../replay-core/README.md#the-camera) say.
  The core's `backgroundToCanvas(image, width, height)` places the level's background, which the camera never moves.
- `mapArtUrl(replay, mapFile, file)` is where a platform art piece's image is, by the `file` of a `layout.art` piece
  and the map file's `artAssets`; it's null for a file the export left out, so skip that piece.
- A `layout.art` piece with a `movement` is on a platform that moves, and stands where the match starts it. The number
  is its platform's place in `layout.movements`: one round of the platform's origin and turn, as
  `[ms, x, y, rotation]` keys, straight between them and repeated every `periodMs` from step 0. Turn the piece about
  the origin by how far the rotation is from the first key's, and move it along with the origin.
- A map file with a `backdrop` animates art over its background, under the level, where the camera never moves it.
  This package doesn't draw it; `replay-viewer` does, in `src/brawltome-art/backdrop*.ts`, and brawlhalla-anims'
  README describes the field. Without it the background is the still picture.
- The core's `bubblesAt(view, offscreenPlayersAt(timeline, step))` gives the off-screen bubbles for a view.

The parts that need no art (`poseAt`, `objectsAt`, `drawOrderAt`, `positionAt`, `tintAt`, the camera and the off-screen
bubbles) live in [`@brawltome/replay-core`](../replay-core), which partner sites use too. This package re-exports the
ones the viewer and the site draw with, and the core's README describes their rules: tints, the camera and the bubbles.

## Files

| File | What it does |
| --- | --- |
| `src/format.ts` | the types of the export's files, and the formats this reads |
| `src/read.ts` | checks a fetched manifest's and art group's format, and format 4's shape |
| `src/load.ts` | loads a match's manifest, art groups, packs and sheets |
| `src/portraits.ts` | the players' heads a manifest names, as pictures for the page |
| `src/map-art.ts` | finds a map's platform art in the art store |
| `src/draw.ts` | draws players and objects on a canvas |
| `src/smaller-sheets.ts` | the copies of a sheet that small pieces are drawn from |
| `src/shelves.ts` | lays the pieces out in such a copy (no DOM) |
| `src/canvas.ts` | a canvas off the page |
| `src/placement.ts` | finds the piece each draw of a frame shows, and where (no DOM) |
| `src/sides.ts` | finds what a bone shows by the way the player faces, when their two sides differ (no DOM) |
| `src/pack.ts` | reads animation packs |

Every published `@brawltome/replay-viewer` bundles `src`, and partner sites keep running old versions.
`tests/published-reader/` is the reader of 0.3.0, the oldest one, and the format 4 tests run with it as well as with
`src`, so the art tests keep covering what those sites run. `src` differs from it in `format.ts` (types and a bone's
name in a view) and in `load.ts`: a player whose file with the rest of their movements is lost is marked missing, and
everyone else's art still loads. It also passes over the players' heads, which `portraits.ts` reads, draws small
pieces from the sheets themselves, and draws a player whose two sides differ as if they were the same.
`tests/published-reader.test.ts` fails when a file of that old reader changes.

The files import each other with their `.ts` extension and use only TypeScript that erases to JavaScript, so the
export's own checks can run them unbundled, under Node and in a plain browser. A workspace that imports the package
needs `"allowImportingTsExtensions": true` (with `"noEmit": true`) in its tsconfig, or tsc rejects those imports.

## Tints

`drawPlayer` and `drawObject` draw a tinted pose into a layer the size of its box, darken it with one fill (or add the offset in
the same fill where it can, as for the hit flash), and draw it onto the canvas; an offset alone is added with `lighter`
over the frame. That's the game's sum wherever the canvas under the player is opaque.

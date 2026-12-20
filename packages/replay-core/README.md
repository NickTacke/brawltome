# @brawltome/replay-core

Plays back a Brawlhalla match from a [BrawlTome replay API](https://api.brawltome.app/docs) timeline, without any
art: each player's animation frame, position, facing, weapon and tint at a step, the game objects drawn then, and the
game's own camera. It is the part BrawlTome's match page and [`@brawltome/replay-viewer`](../replay-viewer) share. Use
it directly to draw a match your own way; use the viewer for a ready React player.

No dependencies, no DOM, no Node APIs: it runs in a browser, a worker, Node, Bun or Deno.

## Install

```sh
npm i @brawltome/replay-core
```

## Example

```ts
import {
  cameraBoundsOf,
  cameraTrack,
  objectsAt,
  poseAt,
  slotsOf,
  stepAt,
  timelineFromReplay,
  viewToCanvas,
} from '@brawltome/replay-core'

// replayTimeline: what @brawltome/api-client's getTimeline returns
const timeline = timelineFromReplay(replayTimeline)
const camera = cameraTrack(timeline, cameraBoundsOf(timeline), { fps: 60 })

function draw(ctx: CanvasRenderingContext2D, timeMs: number) {
  const step = stepAt(timeline, timeMs)
  const view = camera.at(step)

  if (!view) {
    return
  }

  ctx.setTransform(...viewToCanvas(view, ctx.canvas.width, ctx.canvas.height))

  for (const slot of slotsOf(timeline)) {
    const pose = poseAt(timeline, slot, step)

    if (pose) {
      const [animationClass, animationName] = timeline.animations[pose.animationIndex]
      // draw the player at pose.x, pose.y (their feet, in level units), frame pose.frame of that animation
    }
  }

  for (const object of objectsAt(timeline, step)) {
    // object.matrix takes the object's own units to level units
  }
}
```

Steps are the game's 16 ms ticks (`timeline.stepMs`). Every function that takes a step takes a fractional one too:
positions and the camera ease between samples, everything else reads the step before. Level units are the game's,
y down; a player's position is their feet.

## API

| Call | What it gives |
| --- | --- |
| `timelineFromReplay(replayTimeline)` | the API's timeline in the shape the calls below read. `ReplayTimelineInput` is what it reads; the client's `ReplayTimeline` fits it |
| `poseAt(timeline, slot, step, frameCount?)` | a player's animation index and frame, position, facing, weapon, look and tint, or undefined while nothing is shown (before the spawn, after a KO). `frameCount(animationIndex)` keeps the frame on the animation's last |
| `objectsAt(timeline, step, frameCount?)` | the objects drawn: animation index and frame, look, `matrix`, alpha, `behind` (drawn under the players), owner |
| `positionAt(timeline, slot, step)` | a player's feet, between the samples the timeline takes every `positions.every` steps |
| `playerStateAt(timeline, slot, step)` | status, damage, stocks, weapon, move, buttons held, facing, in air, on a wall, in hitstun, dodging |
| `slotsOf(timeline)` | the players' slots in order |
| `pathBetween(timeline, slot, from, to)` | where a player went, as runs of points, cut while they're out of play |
| `stocksOf(timeline, slot)`, `stockAt(stocks, step)` | a player's lives as spans of steps, from each spawn to the next, and the one a step falls in |
| `tintAt(timeline, slot, step)` | the colour the game draws a player in, see [Tints](#tints) |
| `cameraTrack(timeline, bounds, options)`, `cameraAt(track, step)` | the game's camera, see [The camera](#the-camera) |
| `cameraBoundsOf(timeline)` | the level's camera bounds: from the timeline once it carries the level, until then from where the players went |
| `viewToCanvas(rect, width, height)` | the matrix that shows a rectangle of the level on a canvas, fitted and centred |
| `offscreenPlayersAt(timeline, step)`, `bubblesAt(view, players)`, `bubbleMatrix(bubble)` | the bubbles at the screen's edge for players out of view, see [Off screen](#off-screen) |
| `stepAt`, `timeAt`, `durationMsOf`, `clampStep`, `stepMsOf` | between steps and milliseconds from the match's first step |
| `hitboxesAt`, `hurtboxesAt`, `launchesAt` | the planned fields at a step, see below; empty until a timeline carries them |

### Planned fields

bh-native will record more than version 1 of the timeline has: the level's geometry (platforms, blast zones, camera
bounds), positions every step, hit and hurt boxes, and launches with their knockback, stun and DI. Their shapes are in
`src/planned.ts` (`StageGeometry`, `BoxFrame`, `BoxShape`, `Launch`), and `Timeline` has room for them, so code can be
written for them now. They are a plan: they may change before the API carries them, and the timeline's `version` says
when they do.

## Files

| File | What it does |
| --- | --- |
| `src/replay-timeline.ts` | the API's timeline and its conversion to the line shape |
| `src/timeline.ts` | a player's pose and the objects drawn at a step of a replay line |
| `src/state.ts` | a player's status, damage, stocks, move and buttons at a step |
| `src/path.ts` | where a player went between two steps |
| `src/stocks.ts` | a player's lives as spans of steps |
| `src/steps.ts` | reads a line's lists of changes by step |
| `src/tint.ts` | the colour the game draws a player in at a step |
| `src/camera.ts` | the game's camera over a replay line |
| `src/bounds.ts` | camera bounds for a timeline without the level |
| `src/offscreen.ts` | the bubbles the game draws for players out of view |
| `src/clock.ts` | steps and milliseconds |
| `src/planned.ts`, `src/boxes.ts` | the fields bh-native will add, and reading them at a step |
| `src/geometry.ts` | rectangles and matrices |

The files import each other with their `.ts` extension and use only TypeScript that erases to JavaScript, so
brawlhalla-anims' checks can run them unbundled, under Node and in a plain browser. npm gets the bundle in `dist/`;
inside this repo the root `tsconfig.json` points the package name at `src/`.

## Tints

Besides the animation, the game draws each player in a colour transform: each channel times a multiplier plus an
offset (alpha kept). It works the tint out once a frame, and the first match wins:

| When | Tint (multiplier / offset) | From the line |
| --- | --- | --- |
| after a respawn (until they start a move or 2.5 s pass) | `ffffff / 666666` while the clock is in the first 100 ms of every 300, none between: a blink | `afterRespawn`, `stepZeroTime` |
| the player can't be hit (a dodge, among others) | `ffffff / 333333`, lighter | `invulnerable` |
| for 175 ms after a hit, its step included (11 steps) | `555555 /` the damage's colour: `aaaaaa` at 0, `aaaa00` at 50, `aa6600`, `aa0000`, `7f0000`, `5d0000`, `310000` from 300, in a straight line between, each channel cut to a whole number | `lastHit`, `damage` |
| both air jumps used | `bbbbbb / 111111`, darker | `airJumpsUsed` |

`tintAt(timeline, slot, step)` plays the rule; `poseAt` puts it in the pose as `tint`. A line without `stepZeroTime`
has no tints. Modes the lines don't cover (volleyball, horde, the tutorial, the training room) are left out.

## The camera

The game's camera updates once per drawn frame and eases by a fixed fraction per update, tuned for one step a frame.
`src/camera.ts` plays its rules one step at a time over what the line carries, in the level's CameraBounds:

- each player is framed from 80 units above their feet, with 480 units of room to either side and 270 above and below.
  In a match of two players, thrown weapons and crates are framed too (320 by 180 of room), the view growing towards a
  crate by no more than 9.6 units a step;
- a window, the bounds fitted to the screen's shape (16:9), pans towards the target's middle by 0.025 of the way a
  step, and the target is kept inside it;
- each side of the view eases towards the target: inwards by 0.384/18 of the way a step, at least 2.5 units;
  outwards no faster than 10.4 units a step more than the step before (5.85 up and down);
- the view is at least 2100 by 1400 (or the bounds' size), grown about its middle, and fitted to the screen's shape;
- it stays still for the match's first 3 seconds, and once 6 seconds are past it holds for half a second after it
  last grew.

Against the camera recorded from the game over whole matches, the view's middle is off by a median 0.3 to 0.4 % of
its width, and its width by a median 0 to 0.2 %.

### Frame rate and speed

Those rates are per update, and the game updates once per drawn frame, after the steps the frame ran. A replay's
speed changes how many steps a frame runs: its clock moves by the frame's time times the speed. So the camera moves
differently at each speed. At 2x it eases once for every two steps; at 0.5x it eases at every step, but the half
second's hold, which is timed by the real clock, lasts half as many steps. A frame that runs no step leaves the camera
alone.

A track keeps each update's view at the time its frame is drawn: the frame's replay clock, less the one step a step
takes to show, so between the frame's last step and the next. Every frame is then moved back by how far past its last
step a frame is on average (about half a step at 60 fps), as the game shows a frame's view with the players at its last
step. `cameraAt` eases between those frames in time. Read
step by step instead, the view would stand still on screen wherever a frame runs two steps (one step in 25 at 60 fps,
every frame at 2x) and then jump two steps' worth. `track.steps` still holds the view the game shows at each step.

A caller that plays a match at more than one speed passes `cameraTrack` both of these, and keeps a track per speed:

| Option | What to pass | Left out |
| --- | --- | --- |
| `fps` | the frame rate the match is drawn at (a 60 Hz screen: 60) | a frame lasts one step's 16 ms |
| `speed` | how fast the playback clock runs: the speed picked, times any slow-down the page adds | 1 |

- A track plays the match from its first step at one speed. The game carries its camera on across a change of speed
  or a seek; a page that changes speed reads the other track from there on, and has to cover the jump itself.
- The game's own speeds are 0.25, 0.5, 1, 2 and 5; any speed above 0 works here.
- A speed of 0 or less throws a `RangeError`. At 0 the game is paused: no step runs, so its camera stays where it is,
  and a page shows the view it last had. Backwards (the game's -0.25 to -5) it steps the match back every frame and
  eases the camera on from wherever it was, towards where the players were, so its path depends on where the rewind
  began and a track from the match's start can't hold it.

## Off screen

When a player's feet are past an edge of the camera's view, by any amount, the game draws a bubble at the edge:

- only while the player is in play (the line's `live`), and for 146 ms after a KO, while it fades and slides out by
  630 units times how far it has faded;
- each side the player is past holds the bubble's middle 210 units inside it; along an edge it follows the player.
  It's centred on the middle of the body, 80 units above the feet;
- the player isn't drawn twice: their own sprite moves to the bubble (`bubble.player`), at the world's scale, with
  their weapon and tint. Objects stay where they are;
- the art is a circle of radius 165 units with an arrow that turns in eight steps of 45 degrees, to the side or
  corner the player is past. `bubbleMatrix(bubble)` places that art; BrawlTome's own player draws it from the export
  (`manifest.offscreenBubble`) after everything else;
- two bubbles at the same side overlap; the game doesn't move one aside.

## Publishing

Bump `version` in `package.json`, merge, then push the tag `replay-core-v<version>` on that commit:
`.github/workflows/replay-core-publish.yml` stages it on npm with provenance. It goes live once a maintainer approves it
under Staged Packages on npmjs.com (or `npm stage approve <id>`), with 2FA. Publish it before a viewer release that
needs the new version.

## License

MIT

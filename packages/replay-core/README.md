# @brawltome/replay-core

Reads a Brawlhalla match at any step: where everyone is, what they're doing and what the game's camera shows.
[Try it in the docs](https://api.brawltome.app/docs/replay-core).

It takes a timeline from the [BrawlTome replay API](https://api.brawltome.app/docs) and has no art of its own, so you
draw the match your own way. [`@brawltome/replay-viewer`](https://www.npmjs.com/package/@brawltome/replay-viewer) is
the ready React player built on it.

## Install

```sh
npm i @brawltome/replay-core
```

No dependencies, no DOM, no Node APIs: it runs in a browser, a worker, Node, Bun or Deno.

## Example

`match.ts` reads the match, once:

```ts
import {
  cameraBoundsOf,
  cameraTrack,
  collisionBoundsOf,
  timelineFromReplay,
} from '@brawltome/replay-core'

// from getTimeline of @brawltome/api-client
export const timeline = timelineFromReplay(replayTimeline)

const { stage } = timeline
const bounds = cameraBoundsOf(timeline)

export const camera = cameraTrack(timeline, bounds, {
  fps: 60,
  floor: stage && collisionBoundsOf(stage),
})
```

`draw.ts` draws it at a time:

```ts
import { drawOrderAt, objectsAt, poseAt, stepAt, viewToCanvas } from '@brawltome/replay-core'
import { camera, timeline } from './match'

export function draw(ctx: CanvasRenderingContext2D, timeMs: number) {
  const step = stepAt(timeline, timeMs)
  const view = camera.at(step)

  if (!view) {
    return
  }

  ctx.setTransform(...viewToCanvas(view, ctx.canvas.width, ctx.canvas.height))

  for (const { slot, object } of drawOrderAt(timeline, step, objectsAt(timeline, step))) {
    if (object) {
      // object.matrix takes the object's own units to level units
      continue
    }

    const pose = poseAt(timeline, slot, step)

    if (pose) {
      const [animationClass, animationName] = timeline.animations[pose.animationIndex]
      // draw frame pose.frame of that animation at pose.x, pose.y
    }
  }
}
```

A step lasts `timeline.stepMs` ms. Steps can be fractional: positions and the camera ease between samples, everything
else reads the step before. Level units are the game's, y down; a player's position is their feet.

## API

| Call | Gives |
| --- | --- |
| `timelineFromReplay(replayTimeline)` | the `Timeline` the calls below read. It takes a `ReplayTimelineInput`, which the client's `ReplayTimeline` fits |
| `poseAt(timeline, slot, step, frameCount?)` | a player's animation index and frame, position, facing, weapon, look, tint and tilt, or undefined while they aren't drawn: a step the replay records no animation or position for, from a KO until the sidekick brings them back, and for good after their last stock. `frameCount(animationIndex)` holds the frame on the animation's last |
| `objectsAt(timeline, step, frameCount?)` | the objects drawn: animation index and frame, look, `matrix`, alpha, `behind` (drawn under every player), `order`, owner |
| `positionAt(timeline, slot, step)` | a player's feet: the exact place at each step where the API has `motion`, else eased between the samples taken every `positions.every` steps |
| `velocityAt(timeline, slot, step)` | how fast a player moves, in level units per 1/24 s as the game counts it, or undefined where the API has no `motion` |
| `playerStateAt(timeline, slot, step)` | status, damage, stocks, weapon, move, buttons held, facing, in air, on a wall, in hitstun, dodging |
| `slotsOf(timeline)` | the players' slots in order |
| `moveNotation(move)` | a move's game name as players write it: `sair` for `SwordAirSide`, empty for a name that is no attack |
| `drawOrderAt(timeline, step, objects)` | the players and the `objects` from `objectsAt` in the order to draw them, each as a `slot` or an `object`. The game puts most effects right over or under one player, so they can lie between two. For a replay parsed before the parser recorded that, the `behind` objects come first, then the players by slot, then the other objects |
| `pathBetween(timeline, slot, from, to)` | where a player went, as runs of points, cut while they're out of play |
| `stocksOf(timeline, slot)`, `stockAt(stocks, step)` | a player's stocks as spans of steps, from each spawn to the next, and the one a step falls in |
| `cameraBoundsOf(timeline)` | the camera bounds from `timeline.stage`, else from where the players went |
| `viewToCanvas(rect, width, height)` | the matrix that shows a rectangle of the level on a canvas, fitted and centred |
| `stepAt`, `timeAt`, `durationMsOf`, `clampStep`, `stepMsOf` | between steps and milliseconds from the match's first step |

### The stage

`timelineFromReplay` reads the API's `stage` (`ReplayStage`) into `timeline.stage` (`StageGeometry`): the camera
bounds, the collision lines as `StageSegment`s and the blast zones, in level units. It is missing for replays parsed
before the parser recorded it.

![The whole stage, with its collision lines in white and its blast zones in red](https://api.brawltome.app/docs/stills/stage.webp)

| Call | Gives |
| --- | --- |
| `stageFromReplay(stage)` | the `StageGeometry` of a `ReplayStage` |
| `segmentAt(segment, step)` | where a collision line is at a step, or undefined while it isn't there |
| `shadowsAt(timeline, step)` | the shadows the game draws on the ground under players, companions, gadgets and thrown weapons: a flat ellipse each, from `fromX`, `fromY` to `toX`, `toY`, with its `height`, how far its top lies above the ground (`lift`) and its `alpha`. Draw them over the stage and under everything else |
| `collisionBoundsOf(stage)` | the box around the collision lines, the camera's `floor` option |

### Hurtboxes and launches

`timelineFromReplay` reads the API's `hurtboxes` and `launches` too. Both are null for replays parsed before the
parser recorded them.

| Hurtbox | Launch |
| --- | --- |
| ![A capsule around the player who is hit](https://api.brawltome.app/docs/stills/hurtboxes.webp) | ![An arrow from the hit through the launched player](https://api.brawltome.app/docs/stills/launches.webp) |
| the capsule the game tested when the axe hit | the way the hit sends the player, through the stun |

| Call | Gives |
| --- | --- |
| `hurtboxesAt(timeline, step)` | the capsule of each player the game tested at the step: `slot`, the ends of its line (`fromX`, `fromY`, `toX`, `toY`) and `radius`, in level units. Most steps have none |
| `launchesAt(timeline, step)` | each player still in the stun of their last launch, with the launch and `progress`, 0 at the hit and 1 when the stun ends. A new hit starts the stun over |
| `launchDirection(angle)` | the unit vector a launch's `angle` (or `angleBeforeDi`) sends a player along, in level units, y down |

`timelineFromReplay` leaves `hitboxes` and `casts` out; read them from the API's timeline.

## Tints

`tintAt(timeline, slot, step)` is the colour transform the game draws a player in, and `poseAt` puts it in the pose
as `tint`: each channel (0 to 1) times `multiply`, plus `add / 255`, alpha kept. Undefined for no tint.

| A blink | Lighter | The damage's colour | Darker |
| --- | --- | --- | --- |
| ![Volkov drawn lighter after a respawn](https://api.brawltome.app/docs/stills/tint-respawn.webp) | ![Teros drawn a little lighter in a dodge](https://api.brawltome.app/docs/stills/tint-dodge.webp) | ![Volkov drawn yellow by a hit](https://api.brawltome.app/docs/stills/tint-hit.webp) | ![Volkov drawn darker in the air](https://api.brawltome.app/docs/stills/tint-jumps.webp) |
| lighter for 100 ms of every 300 after a respawn, until a move or 2.5 s | the player can't be hit, as in a dodge | for 175 ms after a hit | both air jumps used |

The first that matches wins. A timeline without `stepZeroTime` has no tints.

## Tilt

A hard hit sends a player flying along their own body: the pose then has a `tilt`. Move the art's origin by `tilt.x`
and `tilt.y` from the feet, turn it by `tilt.angle` (radians, clockwise), then mirror it for a player facing left. It
ends when they slow down to 50 level units per 1/24 s, and only another hit starts it again. On the ground there is
none, but after a bounce it is back. A player held against a wall by a move's repeated hits lies the way they bounce
off it.

## The camera

`cameraTrack` plays the game's camera over the match, inside the bounds it is given; `cameraAt(track, step)` or
`track.at(step)` is the rectangle of the level it shows, eased in time between the frames the game drew. Against the
camera recorded from the game over 19 whole matches, 98 steps in 100 are within 0.1 % of the view's width.

| The game's camera | The whole stage |
| --- | --- |
| ![The camera close on both players](https://api.brawltome.app/docs/stills/camera-game.webp) | ![The same moment with the whole stage in view](https://api.brawltome.app/docs/stills/camera-stage.webp) |
| what `cameraTrack` gives at a step | the same step, with `viewToCanvas` on a rectangle of your own |

The game updates its camera once per drawn frame, and a replay's speed changes how many steps a frame runs, so the
camera moves differently at each frame rate and speed. A track is for one of each:

| Option | What to pass | Left out |
| --- | --- | --- |
| `fps` | the frame rate the match is drawn at (a 60 Hz screen: 60) | a frame lasts one step (`timeline.stepMs`) |
| `speed` | how fast the playback clock runs: the speed picked, times any slow-down the page adds | 1 |
| `floor` | `collisionBoundsOf(timeline.stage)`, when `stage` is set | no room below a player on the spawn bot, and items framed anywhere |

- Keep a track per speed. A track plays the match from its first step; the game carries its camera on across a
  change of speed or a seek, so a page that changes speed has to cover the jump between tracks itself.
- The game's own speeds are 0.25, 0.5, 1, 2 and 5; any speed above 0 works.
- A speed of 0 or less throws a `RangeError`. Paused, show the view the camera last had.
- `track.steps` holds the view the game shows at each step, without the easing between frames.

### The screen shake

The game shakes the screen on a hard hit and on a KO. `shakeAt(timeline, step)` is how far the level moves at a step,
`{ x, y }` in 1920ths of the shown frame's width, or undefined while the screen is still. The game draws the backdrop
behind the level without it. A step always gives the same shake, so a paused match stays still.

```ts
const matrix = viewToCanvas(view, canvas.width, canvas.height)
const shake = shakeAt(timeline, step)

if (shake) {
  matrix[4] += (shake.x / 1920) * canvas.width
  matrix[5] += (shake.y / 1920) * canvas.width
}
```

Leave it out for a visitor who asked their system for less motion. Replays parsed before the parser recorded the
API's `shakes` have none.

## The sidekicks

Each player has a sidekick: it flies about near the top of the stage, comes for them after a KO, carries them back in
and lets go. `sidekickTrack(timeline, viewAt)` plays them through the match, and `track.at(step, view)` lists the ones
to draw, each with its animation, frame, look, matrix and `layer`:

| When | `layer` | Draw it |
| --- | --- | --- |
| it waits or comes | `behindLevel` | over the backdrop, behind the platforms, in the level's `tint` |
| it carries a player or lets go | `underPlayers` | over the platforms, under every player |
| it flies across for the Sidekick Summoner | `overPlayers` | over every player |

```ts
const sidekicks = sidekickTrack(timeline, (step) => camera.at(step) ?? bounds)

for (const sidekick of sidekicks.at(step, view)) {
  drawSidekick(sidekick)
}
```

- The game draws a waiting sidekick by its camera, so keep a track per camera, as with `cameraTrack`.
- A replay doesn't hold where one waits: the game picks each spot at random. The track flies them by the game's own
  rule, the same way each time. Carrying and letting go are where the match had them.

Replays parsed before the parser recorded the API's `sidekicks` have none.

## Off screen

`bubblesAt(view, offscreenPlayersAt(timeline, step))` gives the bubble the game draws at the edge of the view for
each player whose feet are past it, until the step they are knocked out.

![Teros past the right edge, drawn inside a pale bubble](https://api.brawltome.app/docs/stills/off-screen.webp)

- Draw the player at `bubble.player` instead of their own position: the game moves the sprite into the bubble, at
  the world's scale, with their weapon and tint. Objects stay where they are.
- The art is a circle of radius 165 units with an arrow, turned in eight steps of 45 degrees to the side or corner
  the player is past. `bubbleMatrix(bubble)` places it; draw it after everything else.

## License

MIT

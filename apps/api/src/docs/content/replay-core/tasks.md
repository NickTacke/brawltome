## Draw the players

A pose says which frame of which animation to draw, and where. A player who isn't drawn, such as just after a KO, has none.

```ts draw.ts
for (const slot of slotsOf(timeline)) {
  const pose = poseAt(timeline, slot, step)

  if (pose) {
    drawSprite(pose.animationIndex, pose.frame, {
      x: pose.x,
      y: pose.y,
      isFlipped: !pose.facingRight,
    })
  }
}
```

![Both players on the stage, with their names over them](https://api.brawltome.app/docs/stills/names.webp)

## Draw objects between the players

Weapons, items and effects can lie between two players. The last in the list is on top.

```ts draw.ts
const objects = objectsAt(timeline, step)

for (const { slot, object } of drawOrderAt(timeline, step, objects)) {
  if (object) {
    drawObject(object)
  } else {
    drawPlayer(slot)
  }
}
```

## Follow the game's camera

A track holds the whole match, so make it once. Another speed needs another track.

```ts draw.ts
// once
const { stage } = timeline
const bounds = cameraBoundsOf(timeline)
const camera = cameraTrack(timeline, bounds, {
  fps: 60,
  floor: stage && collisionBoundsOf(stage),
})

// every frame
const { width, height } = ctx.canvas
const view = camera.at(step)

if (view) {
  ctx.setTransform(...viewToCanvas(view, width, height))
}
```

![The camera close on both players](https://api.brawltome.app/docs/stills/camera-game.webp)

## Show the whole stage

`viewToCanvas` fits any rectangle of the level, so leave the camera out.

```ts draw.ts
const { width, height } = ctx.canvas
const bounds = cameraBoundsOf(timeline)

ctx.setTransform(...viewToCanvas(bounds, width, height))
```

![The same moment with the whole stage in view](https://api.brawltome.app/docs/stills/camera-stage.webp)

## Draw the stage's lines

Platforms move, so ask for each line at the step. `stage` is missing for older replays.

```ts draw.ts
const platforms = timeline.stage?.platforms ?? []

for (const platform of platforms) {
  const line = segmentAt(platform, step)

  if (line) {
    ctx.moveTo(line.fromX, line.fromY)
    ctx.lineTo(line.toX, line.toY)
  }
}
```

![The whole stage, with its collision lines in white and its blast zones in red](https://api.brawltome.app/docs/stills/stage.webp)

## Trace where a player went

Here since their last spawn. A longer path comes in runs, cut at each KO.

```ts draw.ts
const stocks = stocksOf(timeline, 1)
const from = stockAt(stocks, step)?.fromStep ?? 0

for (const run of pathBetween(timeline, 1, from, step)) {
  ctx.moveTo(run[0].x, run[0].y)

  for (const point of run) {
    ctx.lineTo(point.x, point.y)
  }
}
```

![A line for each player over the stage, where they went this stock](https://api.brawltome.app/docs/stills/path.webp)

## Show what a hit does

The capsule the game tested, then the way the hit sends the player.

```ts draw.ts
for (const box of hurtboxesAt(timeline, step)) {
  drawCapsule(box, box.radius)
}

for (const { launch, progress } of launchesAt(timeline, step)) {
  const { x, y } = launchDirection(launch.angle)

  drawArrow(launch.victim, x, y, launch.strength * (1 - progress))
}
```

| Hurtbox | Launch |
| --- | --- |
| ![A capsule around the player who is hit](https://api.brawltome.app/docs/stills/hurtboxes.webp) | ![An arrow from the hit through the launched player](https://api.brawltome.app/docs/stills/launches.webp) |

## Tint a player like the game

A pose has a `tint` while the game colours the player. Most of the time there is none.

```ts draw.ts
if (pose.tint) {
  const { multiply, add } = pose.tint

  // the same for green and blue
  red = red * multiply[0] + add[0] / 255
}
```

| Respawned | Can't be hit | Just hit | Both air jumps used |
| --- | --- | --- | --- |
| ![Volkov drawn lighter after a respawn](https://api.brawltome.app/docs/stills/tint-respawn.webp) | ![Teros drawn a little lighter in a dodge](https://api.brawltome.app/docs/stills/tint-dodge.webp) | ![Volkov drawn yellow by a hit](https://api.brawltome.app/docs/stills/tint-hit.webp) | ![Volkov drawn darker in the air](https://api.brawltome.app/docs/stills/tint-jumps.webp) |

## Turn a launched player like the game

A hard hit turns the player along the way they fly. The pose has a `tilt` for as long as it lasts.

```ts draw.ts
const { angle, x, y } = pose.tilt ?? { angle: 0, x: 0, y: 0 }

ctx.translate(pose.x + x, pose.y + y)
ctx.rotate(angle)
ctx.scale(pose.facingRight ? 1 : -1, 1)
```

## Draw a player off screen

Draw them at `bubble.player` instead of where they are, then the bubble over it.

```ts draw.ts
const players = offscreenPlayersAt(timeline, step)

for (const bubble of bubblesAt(view, players)) {
  drawPlayer(bubble.slot, bubble.player.x, bubble.player.y)

  ctx.save()
  ctx.transform(...bubbleMatrix(bubble))
  drawBubble(bubble.alpha)
  ctx.restore()
}
```

![Teros past the right edge, drawn inside a pale bubble](https://api.brawltome.app/docs/stills/off-screen.webp)

## Read damage and buttons

Everything that isn't drawing: damage, stocks, weapon, move and the buttons held.

```ts score.ts
const player = playerStateAt(timeline, 1, step)

if (player?.isInPlay) {
  showDamage(player.damage, player.stocks)
  showButtons(player.input)
}
```

![The buttons each player holds, next to the match](https://api.brawltome.app/docs/stills/inputs.webp)

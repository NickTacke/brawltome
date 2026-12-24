## The match

```ts
timelineFromReplay(replayTimeline) // a timeline, for the calls below
slotsOf(timeline) // the players' slots, in order
```

## Players

```ts
poseAt(timeline, slot, step) // the frame to draw, and where
positionAt(timeline, slot, step) // only their feet
velocityAt(timeline, slot, step) // how fast they move, from the timeline's motion
playerStateAt(timeline, slot, step) // damage, stocks, weapon, move, buttons
moveNotation(move) // sair for SwordAirSide, empty for what is no attack
tintAt(timeline, slot, step) // the colour the game draws them in
pathBetween(timeline, slot, from, to) // where they went
```

## Objects

```ts
objectsAt(timeline, step) // weapons, items and effects to draw
drawOrderAt(timeline, step, objects) // players and objects, last on top
```

## Time

```ts
stepAt(timeline, 5_000) // the step 5 seconds in
timeAt(timeline, step) // the milliseconds at a step
durationMsOf(timeline) // how long the match is
clampStep(timeline, step) // a step kept inside the match
stepMsOf(timeline) // how long a step lasts, 16 ms
```

## Stocks

```ts
stocksOf(timeline, slot) // each stock, from spawn to spawn
stockAt(stocks, step) // the stock a step is in
```

---

## Camera

```ts
cameraTrack(timeline, bounds, options) // the game's camera, for the whole match
cameraAt(track, step) // what it shows, the same as `track.at(step)`
cameraBoundsOf(timeline) // the edges the camera stays inside
viewToCanvas(rect, width, height) // the matrix that fits it on a canvas
shakeAt(timeline, step) // how far a hard hit or a KO shakes the level
sidekickTrack(timeline, viewAt) // the sidekicks that carry players back in
```

## Camera options

```ts
const options = {
  fps: 60, // the frame rate you draw at
  speed: 0.5, // how fast the match plays
  floor: collisionBoundsOf(stage), // a far item can't pull the view off the stage
}
```

## Stage

```ts
segmentAt(segment, step) // where a platform is
collisionBoundsOf(stage) // the box around every platform
shadowsAt(timeline, step) // the shadows under players and items
stageFromReplay(stage) // only the stage, without a timeline
```

## Hits

```ts
hurtboxesAt(timeline, step) // the capsules the game tested
launchesAt(timeline, step) // who is in stun, and how far through
launchDirection(launch.angle) // which way that sends them
```

## Off screen

```ts
offscreenPlayersAt(timeline, step) // what `bubblesAt` needs of each player
bubblesAt(view, players) // a bubble per player past the edge
bubbleMatrix(bubble) // the matrix that places its art
```

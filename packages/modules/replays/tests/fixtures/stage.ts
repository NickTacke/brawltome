// a line's timeline.stage as bh-native writes it (its cli test "a line writes the stage last in the timeline"): a
// fixed floor, a soft platform that comes and goes and moves while it's there, and blast zones with a hard left side
export function lineStage() {
  return {
    step: 2,
    collisionTypes: [
      [1, 'HardCollision'],
      [2, 'SoftCollision'],
      [128, 'MudCollision'],
    ],
    collisions: [
      { type: 1, line: [0, 400, 1000, 400.5] },
      {
        type: 2,
        line: [5, 6, 7, 8],
        from: 50,
        to: 90,
        moves: [
          [50, 5, 6, 7, 8],
          [89, 15.5, 6, 17.5, 8],
        ],
      },
    ],
    respawns: [
      [100, -20.5, true],
      [300, 0, false],
    ],
    cameraBounds: [-1280, -546.35, 4800, 2700],
    blastZones: {
      left: -2000,
      top: -1046.35,
      right: 4240,
      bottom: 2653.65,
      extra: 200,
      hardLeft: true,
      hardRight: false,
      softTop: true,
    },
  }
}

// a line's timeline.motion and timeline.hitboxes as bh-native writes them (its cli tests "a line writes each player's
// motion as whole-number changes from the step before" and "a line writes each use of a move's area by step"), with
// values shaped like a ranked match's

// keyed by slot. x 105, 105, 112 tenths; a NaN the game held comes out as null, and the next change skips it
export function lineMotion() {
  return {
    '1': {
      from: 3,
      x: [105, 0, 7],
      y: [-20, -1, -2],
      vx: [0, 125, 0],
      vy: [-50, 0, 125],
      fastFall: [
        [3, false],
        [5, true],
      ],
    },
    '2': {
      from: 3,
      x: [15800, null, 4],
      y: [9000, 0, 0],
      vx: [0, 0, 0],
      vy: [0, 0, 0],
      fastFall: [[3, false]],
    },
  }
}

export function lineHitboxes() {
  return [
    {
      player: 1,
      move: 'SwordNLight',
      from: 102,
      steps: [
        [
          [0, 160, 60.5, 45, 33],
          [1, 130, 90, 20, 10],
        ],
        [[0, 161, 60, 45, 33]],
      ],
    },
    { player: 2, move: 'BaseSmashUp', from: 401, steps: [[[0, 1099.1, 1369, 0, 0]]] },
  ]
}

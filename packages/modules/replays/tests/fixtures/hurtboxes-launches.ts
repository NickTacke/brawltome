// a line's timeline.hurtboxes and timeline.launches as bh-native writes them (its cli tests "a line writes each
// player's hurtbox by step, in tenths from the last" and "a line writes each launch, with the DI's angle before it or
// null"), with values shaped like a ranked match's

// keyed by slot. a null is a step the game didn't test the player at, and the next change skips it
export function lineHurtboxes() {
  return {
    '1': {
      from: 537,
      x: [12189, 151, null, 159],
      y: [9000, 0, null, -12],
      lineX: [0, 0, null, 0],
      lineY: [-150, 0, null, 0],
      radius: [725, 0, null, 0],
    },
    '2': {
      from: 7,
      x: [1005, null, 5],
      y: [-300, null, -50],
      lineX: [0, null, 0],
      lineY: [-400, null, 200],
      radius: [300, null, 50],
    },
  }
}

export function lineLaunches() {
  return [
    {
      step: 40,
      attacker: 1,
      victim: 2,
      move: 'BowSAir',
      strength: 40,
      angle: 18,
      stunMs: 235,
      di: 'up',
      angleBeforeDi: 0.5,
    },
    {
      step: 50,
      attacker: 0,
      victim: 1,
      move: 'SwordNLight',
      strength: 50.5,
      angle: -12.3,
      stunMs: 320,
      di: '',
      angleBeforeDi: null,
    },
    {
      step: 648,
      attacker: 2,
      victim: 1,
      move: 'AxeAir',
      strength: 43.6,
      angle: 58.2,
      stunMs: 448,
      di: '',
      angleBeforeDi: null,
    },
  ]
}

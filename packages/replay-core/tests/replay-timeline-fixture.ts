import type { ReplayTimeline } from '@brawltome/api-client'

// a short match of two players in the replay api's shape: player 1 walks right and is knocked out at step 60, player 2
// stands still holding a sword
export function replayTimeline(): ReplayTimeline {
  const series = { inAir: [], onWall: [], dodging: [], gravityCancel: [], airJumpsUsed: [], invulnerable: [] }

  return {
    version: 1,
    build: 'test',
    patch: '11.00',
    stepMs: 16,
    startStep: 10,
    endStep: 100,
    stepZeroTime: 2000,
    events: [{ step: 60, type: 'ko', player: 1, killer: 2, damage: 120, teamKo: false }],
    positions: {
      every: 10,
      slots: [
        { slot: 1, from: 10, x: [0, 100, 200, 300, 400, 5000, 5000, 0, 0, 0], y: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
        {
          slot: 2,
          from: 10,
          x: [900, 900, 900, 900, 900, 900, 900, 900, 900, 900],
          y: [-50, -50, -50, -50, -50, -50, -50, -50, -50, -50],
        },
      ],
    },
    state: [
      {
        slot: 1,
        ...series,
        status: [
          [10, 'live'],
          [60, 'ko'],
          [80, 'live'],
        ],
        damage: [
          [10, 0],
          [30, 45.5],
          [80, 0],
        ],
        stocks: [
          [10, 3],
          [60, 2],
        ],
        weapon: [[10, 'Unarmed']],
        move: [
          [10, ''],
          [20, 'NeutralLight'],
          [30, ''],
        ],
        facingRight: [[10, true]],
        hitstun: [
          [30, true],
          [40, false],
        ],
        afterRespawn: [],
        lastHit: [[30, 30]],
        input: [
          [10, ['right']],
          [20, ['right', 'lightAttack']],
          [30, []],
        ],
        animation: [
          [10, 0, 0, 0.5],
          [60, null, 0, 0],
          [80, 1, 0, 1],
        ],
        look: [[10, 0]],
        order: [[10, 1]],
      },
      {
        slot: 2,
        ...series,
        status: [[10, 'live']],
        damage: [[10, 0]],
        stocks: [[10, 3]],
        weapon: [[10, 'Sword']],
        move: [],
        facingRight: [[10, false]],
        hitstun: [],
        afterRespawn: [],
        lastHit: [],
        input: [],
        animation: [[10, 1, 0, 1]],
        look: [[10, 1]],
        order: [[10, 3]],
      },
    ],
    animations: [
      { class: 'a__Animation', name: 'Walk' },
      { class: 'a__Animation', name: 'Idle' },
    ],
    playerLooks: [
      { customArt: [], colorSwaps: [{ from: 0xff0000, to: 0x00ff00, artType: 0 }] },
      { customArt: [{ file: 'Gfx_Sword.swf', name: 'Katana', artType: 1, right: false }], colorSwaps: [] },
    ],
    objects: [
      {
        from: 20,
        to: 40,
        owner: 1,
        follows: null,
        file: 'SFX_1.swf',
        class: 'a_DashForward',
        look: null,
        behind: true,
        order: [
          [20, 0],
          [30, 2],
        ],
        animation: [[20, 0, 0, 1]],
        transform: [
          [20, 1, 0, 0, 1, 0, 0],
          [30, 1, 0, 0, 1, 100, 0],
        ],
        alpha: [],
        tint: null,
      },
    ],
    objectAnimations: [{ class: 'a_DashForward', name: 'Ready' }],
    objectLooks: [],
    stage: null,
    motion: null,
    hitboxes: null,
    hurtboxes: null,
    launches: null,
    casts: null,
    shakes: null,
    sidekicks: null,
  }
}

// a sidekick that carries its player all along
export function replaySidekick(): NonNullable<ReplayTimeline['sidekicks']>[number] {
  return {
    slot: 1,
    file: 'Animation_Robot.swf',
    class: 'a__AnimationRobot',
    look: null,
    tint: [0, 0x543544, 0.48],
    area: [-40, -30, 80, 20],
    states: [[0, 'carrying']],
    animation: [[0, 0, 0, 0]],
    transform: [[0, 1, 0, 0, 1, 50, 50]],
  }
}

// the stage as the api passes it on from the parser: a floor, and a platform that moves while it's there
export function replayStage(): NonNullable<ReplayTimeline['stage']> {
  return {
    step: 2,
    collisionTypes: [
      [1, 'HardCollision'],
      [2, 'SoftCollision'],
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

// one use of a move, as the api passes it on from the parser
export function replayHitboxes(): NonNullable<ReplayTimeline['hitboxes']> {
  return [{ player: 1, move: 'BaseNeutral', from: 20, steps: [[[0, 160, 60.5, 45, 33]], [[1, 161, 60, 45, 33]]] }]
}

// a player's capsule at three steps, the middle one untested, and one launch, as the api passes them on
export function replayHurtboxes(): NonNullable<ReplayTimeline['hurtboxes']> {
  return [
    {
      slot: 1,
      from: 20,
      x: [500, null, 10],
      y: [-300, null, 0],
      lineX: [0, null, 0],
      lineY: [-400, null, 0],
      radius: [250, null, 0],
    },
  ]
}

export function replayLaunches(): NonNullable<ReplayTimeline['launches']> {
  return [
    {
      step: 30,
      attacker: 2,
      victim: 1,
      move: 'SwordNLight',
      strength: 21.4,
      angle: 62.5,
      stunMs: 336,
      di: 'up',
      angleBeforeDi: 45,
    },
  ]
}

// two parts of one attack, the second pointing at the first, as the api passes them on
export function replayCasts(): NonNullable<ReplayTimeline['casts']> {
  return [
    { step: 40, player: 2, move: 'LanceNeutral', powerId: 72, flags: 2155872904, exhausted: false, parent: null },
    { step: 54, player: 2, move: 'LanceNeutralCombo', powerId: 73, flags: 2147484296, exhausted: false, parent: 0 },
  ]
}

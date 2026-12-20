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
        animation: [[20, 0, 0, 1]],
        transform: [
          [20, 1, 0, 0, 1, 0, 0],
          [30, 1, 0, 0, 1, 100, 0],
        ],
        alpha: [],
      },
    ],
    objectAnimations: [{ class: 'a_DashForward', name: 'Ready' }],
    objectLooks: [],
  }
}

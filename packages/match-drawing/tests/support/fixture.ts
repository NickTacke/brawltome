import type { ReplayTimeline } from '@brawltome/api-client'
import type { ReplayStage } from '@brawltome/replay-core'

const noSeries = {
  move: [],
  inAir: [],
  onWall: [],
  dodging: [],
  gravityCancel: [],
  airJumpsUsed: [],
  invulnerable: [],
  afterRespawn: [],
  lastHit: [],
  input: [],
  look: [],
  order: [],
}

// two players for steps 0 to 625 (10 s): player 1 walks right holding a sword, player 2 stands still facing left. a
// thrown hammer flies from step 100 to 200, drawn under the players
export function viewerTimeline(): ReplayTimeline {
  return {
    version: 1,
    build: 'test',
    patch: '11.00',
    stepMs: 16,
    startStep: 0,
    endStep: 625,
    stepZeroTime: null,
    events: [],
    positions: {
      every: 25,
      slots: [
        { slot: 1, from: 0, x: Array.from({ length: 26 }, (_, i) => i * 20), y: new Array(26).fill(0) },
        { slot: 2, from: 0, x: new Array(26).fill(800), y: new Array(26).fill(0) },
      ],
    },
    state: [
      {
        slot: 1,
        ...noSeries,
        // knocked out at 400, back at 450
        status: [
          [0, 'live'],
          [400, 'ko'],
          [450, 'respawning'],
          [460, 'live'],
        ],
        damage: [
          [0, 0],
          [300, 37.5],
        ],
        stocks: [[0, 3]],
        weapon: [[0, 'Sword']],
        facingRight: [[0, true]],
        hitstun: [
          [300, true],
          [320, false],
        ],
        input: [
          [0, ['right']],
          [300, []],
        ],
        animation: [[0, 0, 0, 0.5]],
      },
      {
        slot: 2,
        ...noSeries,
        status: [[0, 'live']],
        damage: [[0, 0]],
        stocks: [[0, 2]],
        weapon: [[0, 'Unarmed']],
        facingRight: [[0, false]],
        hitstun: [],
        animation: [[0, 1, 0, 1]],
      },
    ],
    animations: [
      { class: 'a__Animation', name: 'Run' },
      { class: 'a__Animation', name: 'Idle' },
    ],
    playerLooks: [],
    objects: [
      {
        from: 100,
        to: 200,
        owner: 1,
        follows: null,
        file: 'Gfx_Hammer.swf',
        class: 'a__AnimationWeaponHammer',
        look: null,
        behind: true,
        order: [],
        animation: [[100, 0, 0, 1]],
        transform: [
          [100, 1, 0, 0, 1, 0, -100],
          [200, 1, 0, 0, 1, 500, -100],
        ],
        alpha: [],
        tint: null,
      },
    ],
    objectAnimations: [{ class: 'a__AnimationWeaponHammer', name: 'Thrown' }],
    objectLooks: [],
    stage: null,
    motion: null,
    hitboxes: null,
    hurtboxes: null,
    launches: null,
    casts: null,
    shakes: null,
    sidekicks: null,
    sounds: null,
  }
}

// player 1's sidekick: it waits over the stage, comes for them when they are knocked out at 400, and carries them back
// in from 425 until 450. as in a replay, its last place is on the step before it lets go, here far from the middle
export function viewerSidekick(): NonNullable<ReplayTimeline['sidekicks']>[number] {
  return {
    slot: 1,
    file: 'Animation_Robot.swf',
    class: 'a__AnimationRobot',
    look: null,
    tint: [0, 0x543544, 0.48],
    area: [0, -500, 400, 100],
    states: [
      [0, 'waiting'],
      [400, 'coming'],
      [425, 'carrying'],
      [450, 'waiting'],
    ],
    animation: [[0, 1, 0, 0]],
    transform: [
      [425, 1, 0, 0, 1, 500, -300],
      [449, 1, 0, 0, 1, 1800, -700],
    ],
  }
}

export function timelineWithSidekick(): ReplayTimeline {
  const timeline = viewerTimeline()
  const objectAnimations = [...timeline.objectAnimations, { class: 'a__AnimationRobot', name: 'Ready' }]

  return { ...timeline, objectAnimations, sidekicks: [viewerSidekick()] }
}

export const stageWithBlastZones: ReplayStage = {
  step: 0,
  collisionTypes: [],
  collisions: [],
  respawns: [],
  cameraBounds: [-1000, -800, 3000, 1600],
  blastZones: {
    left: -4000,
    top: -3000,
    right: 4000,
    bottom: 3000,
    extra: 0,
    hardLeft: true,
    hardRight: true,
    softTop: true,
  },
}

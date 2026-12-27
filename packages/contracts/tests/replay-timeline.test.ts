import { describe, expect, test } from 'bun:test'
import type { ReplayTimelineContract } from '../src/replay-timeline'
import { replayTimelineSchema } from '../src/replay-timeline'

const look = {
  customArt: [{ file: 'Gfx_Player.swf', name: 'NoCape', artType: 2, right: false }],
  colorSwaps: [{ from: 0xff0000, to: 0x00ff00, artType: 0 }],
}

const timeline: ReplayTimelineContract = {
  version: 1,
  build: 'dev-1',
  patch: '11.01',
  stepMs: 16,
  startStep: 375,
  endStep: 4343,
  stepZeroTime: 16,
  events: [
    { step: 382, type: 'jump', player: 1, air: false },
    { step: 495, type: 'pickup', player: 2, weapon: 'Cannon' },
    {
      step: 593,
      type: 'hit',
      attacker: 2,
      target: 1,
      move: 'BaseDown',
      weapon: 'Unarmed',
      damage: 8,
      x: 1,
      y: 2,
      teamDamage: false,
    },
  ],
  positions: { every: 4, slots: [{ slot: 1, from: 375, x: [0, 1], y: [0, 1] }] },
  state: [
    {
      slot: 1,
      status: [[375, 'live']],
      damage: [[375, 0]],
      stocks: [[375, 3]],
      weapon: [[375, 'Unarmed']],
      move: [[375, '']],
      facingRight: [[375, true]],
      inAir: [[375, false]],
      onWall: [[375, false]],
      hitstun: [[375, false]],
      dodging: [[375, false]],
      gravityCancel: [[375, false]],
      airJumpsUsed: [[375, 0]],
      invulnerable: [[375, false]],
      afterRespawn: [[375, false]],
      lastHit: [],
      input: [[375, ['right', 'jump']]],
      animation: [[375, 0, 0, 0.384]],
      look: [[375, 0]],
      order: [[375, 0]],
    },
  ],
  animations: [{ class: 'a__KickAnimation', name: 'Ready' }],
  playerLooks: [look],
  objects: [
    {
      from: 380,
      to: 398,
      owner: 1,
      follows: null,
      file: 'SFX_1.swf',
      class: 'a_DashForward',
      look: null,
      behind: false,
      order: [[380, 1]],
      animation: [[380, 0, 0.384, 0.384]],
      transform: [[380, 0.8, 0, 0, 0.8, -375, 369]],
      alpha: [],
      tint: null,
    },
  ],
  objectAnimations: [{ class: 'a_DashForward', name: 'Ready' }],
  objectLooks: [look],
  stage: {
    step: 2,
    collisionTypes: [
      [1, 'HardCollision'],
      [2, 'SoftCollision'],
    ],
    collisions: [
      { type: 1, line: [0, 400, 1000, 400.5] },
      { type: 2, line: [5, 6, 7, 8], from: 50, to: 90, moves: [[50, 5, 6, 7, 8]] },
    ],
    respawns: [[100, -20.5, true]],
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
  },
  motion: [
    {
      slot: 1,
      from: 3,
      x: [105, 0, null, 7],
      y: [-20, -1, 0, -2],
      vx: [0, 125, 0, 0],
      vy: [-50, 0, 0, 125],
      fastFall: [
        [3, false],
        [5, true],
      ],
    },
  ],
  hitboxes: [{ player: 1, move: 'SwordNLight', from: 102, steps: [[[0, 160, 60.5, 45, 33]], [[0, 161, 60, 45, 33]]] }],
  hurtboxes: [
    {
      slot: 2,
      from: 7,
      x: [1005, null, 5],
      y: [-300, null, -50],
      lineX: [0, null, 0],
      lineY: [-400, null, 200],
      radius: [300, null, 50],
    },
  ],
  launches: [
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
  ],
  casts: [
    { step: 640, player: 2, move: 'LanceNeutral', powerId: 72, flags: 2155872904, exhausted: false, parent: null },
    { step: 654, player: 2, move: 'LanceNeutralCombo', powerId: 73, flags: 2147484296, exhausted: false, parent: 0 },
    { step: 1888, player: 1, move: 'PistolAirUpHeavyExhaust', powerId: 176, flags: 0, exhausted: true, parent: null },
  ],
  shakes: [
    [40, 6],
    [50, 4.5],
  ],
  sidekicks: [
    {
      slot: 1,
      file: 'Animation_Robot.swf',
      class: 'a__AnimationRobot',
      look: 0,
      tint: [0, 7563118, 0.44],
      area: [-1000, -450, 2000, 1050],
      states: [
        [0, 'waiting'],
        [16, 'coming'],
        [142, 'carrying'],
      ],
      animation: [[0, 0, 0, 0.5]],
      transform: [[142, 1, 0, 0, 1, -2608, -1667]],
    },
  ],
  sounds: {
    names: ['MUS_Level_Play', 'WEP_Hit_Play', 'MVT_Slide_Play'],
    played: [
      [0, 0, null, null],
      [448, 1, 20.42, null],
      [502, 2, null, 540],
    ],
  },
}

describe('replay timeline contract', () => {
  test('reads a timeline of version 1', () => {
    expect(replayTimelineSchema.parse(timeline)).toEqual(timeline)
  })

  test('reads a timeline from an older parser, without what later ones record', () => {
    const empty = { hitboxes: null, hurtboxes: null, launches: null, casts: null, shakes: null, sidekicks: null }
    const older = { ...timeline, stage: null, motion: null, ...empty, sounds: null }

    expect(replayTimelineSchema.parse(older)).toEqual(older)
  })

  test('refuses a motion value that is not a whole number', () => {
    const motion = [{ ...timeline.motion?.[0], x: [10.5] }]

    expect(replayTimelineSchema.safeParse({ ...timeline, motion }).success).toBe(false)
  })

  test.each([
    ['flags past 32 bits', { flags: 2 ** 32 }],
    ['negative flags', { flags: -1 }],
    ['a parent that is no index', { parent: -1 }],
    ['no player', { player: 0 }],
  ])('refuses a cast with %s', (_name, change) => {
    const casts = [{ ...timeline.casts?.[0], ...change }]

    expect(replayTimelineSchema.safeParse({ ...timeline, casts }).success).toBe(false)
  })

  // a site checking our answers with this schema keeps working when a later release adds a field
  test('takes a timeline with a field it does not know yet', () => {
    expect(replayTimelineSchema.safeParse({ ...timeline, ledges: [] }).success).toBe(true)
  })

  test('refuses a timeline of another version', () => {
    expect(replayTimelineSchema.safeParse({ ...timeline, version: 2 }).success).toBe(false)
  })
})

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
      animation: [[380, 0, 0.384, 0.384]],
      transform: [[380, 0.8, 0, 0, 0.8, -375, 369]],
      alpha: [],
    },
  ],
  objectAnimations: [{ class: 'a_DashForward', name: 'Ready' }],
  objectLooks: [look],
}

describe('replay timeline contract', () => {
  test('reads a timeline of version 1', () => {
    expect(replayTimelineSchema.parse(timeline)).toEqual(timeline)
  })

  // a site checking our answers with this schema keeps working when a later release adds a field
  test('takes a timeline with a field it does not know yet', () => {
    expect(replayTimelineSchema.safeParse({ ...timeline, stage: {} }).success).toBe(true)
  })

  test('refuses a timeline of another version', () => {
    expect(replayTimelineSchema.safeParse({ ...timeline, version: 2 }).success).toBe(false)
  })
})

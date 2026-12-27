import { describe, expect, test } from 'bun:test'
import type { DodgeSource } from '../src/components/match/page/below/dodge-facts'
import { readDodges } from '../src/components/match/page/below/dodges'

type Player = {
  x?: number
  hitstun?: Array<[number, boolean]>
  move?: Array<[number, string]>
  status?: Array<[number, string]>
}

type Scene = {
  kind?: string
  isInAir?: boolean
  // the one who dodges is player 1
  player?: Player
  enemies?: Player[]
  // more that happened, beside the dodge itself
  source?: Partial<DodgeSource['source']>
}

const dodgeStep = 100
// one floor from side to side of the stage
const floor = { line: [-400, 0, 400, 0] }

function standingAt(x: number) {
  return { from: 0, x: [x], y: [0] }
}

// a player who dodges to the right at step 100, with enemies who stand still
function sceneOf({ kind = 'StandardSide', isInAir = false, player = {}, enemies = [{ x: 300 }], source = {} }: Scene) {
  const everybody = [player, ...enemies]
  const slots = everybody.map((_, index) => index + 1)
  const dodge = { step: dodgeStep, type: 'dodge', player: 1, kind, direction: 'right', air: isInAir }

  return {
    source: {
      state: everybody.map((own, index) => ({ slot: index + 1, hitstun: [], move: [], ...own })),
      stage: { collisions: [floor] },
      ...source,
      events: [dodge, ...(source.events ?? [])],
    },
    timeline: {
      positions: { every: 1, ...Object.fromEntries(everybody.map(({ x = 0 }, index) => [index + 1, standingAt(x)])) },
    },
    enemiesOf: (slot: number) => slots.filter((own) => own !== slot),
  } as unknown as DodgeSource
}

function dodgeOf(scene: Scene) {
  const [dodge] = readDodges(sceneOf(scene), 1)

  if (!dodge) {
    throw new Error('the scene has a dodge')
  }

  return dodge
}

const stunnedUntil = (step: number): Player['hitstun'] => [
  [step - 20, true],
  [step, false],
]

// a hitbox of player 2 right where player 1 stands, from two steps into the dodge
const swing = {
  hitboxes: [{ player: 2, from: dodgeStep + 2, steps: [[[0, 0, -60, 40, 40]]] }],
} as unknown as Scene['source']

const cloud = {
  casts: [{ player: 1, move: 'GravityCancelCloud', step: dodgeStep + 10 }],
} as unknown as Scene['source']

describe('why a dodge was made', () => {
  test('is a hit whose stun had just ended', () => {
    expect(dodgeOf({ player: { hitstun: stunnedUntil(dodgeStep - 4) } }).reason).toBe('string')
    expect(dodgeOf({ player: { hitstun: stunnedUntil(dodgeStep - 40) } }).reason).toBe('other')
  })

  test('is not a hit they had done something else after', () => {
    const jump = { events: [{ step: dodgeStep - 2, type: 'jump', player: 1 }] } as unknown as Scene['source']

    expect(dodgeOf({ player: { hitstun: stunnedUntil(dodgeStep - 4) }, source: jump }).reason).toBe('other')
  })

  test('is the ground move it was cancelled into, whatever came before', () => {
    expect(dodgeOf({ player: { hitstun: stunnedUntil(dodgeStep - 4) }, source: cloud }).reason).toBe('cancel')
  })

  test('is a chase for the kind the game calls fast', () => {
    expect(dodgeOf({ kind: 'FastRight' }).reason).toBe('chase')
  })

  test('is an enemy’s swing that came by', () => {
    const during: Player = {
      x: 300,
      move: [
        [0, ''],
        [dodgeStep - 6, 'SwordSide'],
        [dodgeStep + 20, ''],
      ],
    }

    expect(dodgeOf({ enemies: [during], source: swing })).toMatchObject({ reason: 'swing', end: 'worked', enemy: 2 })
  })

  test('is the way back for one in the air with no stage under them', () => {
    expect(dodgeOf({ isInAir: true, player: { x: 900 } }).reason).toBe('back')
    expect(dodgeOf({ isInAir: true, player: { x: 0 } }).reason).toBe('other')
  })
})

describe('the enemy a dodge was about', () => {
  test('is the nearest when nobody did anything', () => {
    expect(dodgeOf({ enemies: [{ x: 300 }, { x: -100 }] })).toMatchObject({ enemy: 3, way: 'out' })
  })

  test('is never one who is out or waits to come back', () => {
    const isOut: Player = { x: -100, status: [[0, 'respawning']] }

    expect(dodgeOf({ enemies: [{ x: 300 }, isOut] })).toMatchObject({ enemy: 2, way: 'in' })
    expect(dodgeOf({ enemies: [isOut] }).enemy).toBeNull()
  })
})

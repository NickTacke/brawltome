import { describe, expect, test } from 'bun:test'
import type { ReplayCast, ReplayTimelineInput } from '@brawltome/replay-core'
import { readLandings } from '../src/components/match/page/replay/landings'
import { readPresses } from '../src/components/match/page/replay/presses'
import { readSwings } from '../src/components/match/page/replay/swings'
import type { FollowUpNode } from '../src/components/match/page/strings/follow-up-node'
import { landedStartersOf, readStarters } from '../src/components/match/page/strings/follow-up-tree'
import { layoutStrands } from '../src/components/match/page/strings/strand-layout'
import { topStringsOf } from '../src/components/match/page/strings/top-strings'

type CastRow = [step: number, player: number, move: string, parent?: number]

function castsOf(rows: CastRow[]): ReplayCast[] {
  return rows.map(([step, player, move, parent]) => ({
    step,
    player,
    move,
    powerId: 0,
    flags: 0,
    exhausted: false,
    parent: parent ?? null,
  }))
}

type HitRow = [step: number, attacker: number, target: number, move: string, damage: number]

type Match = {
  casts: CastRow[]
  hits?: HitRow[]
  kos?: Array<[step: number, player: number]>
  hitstun?: Record<number, Array<[number, boolean]>>
  teamHits?: HitRow[]
}

const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
]

function hitEvent([step, attacker, target, move, damage]: HitRow, teamDamage: boolean) {
  return { step, type: 'hit', attacker, target, move, weapon: 'Sword', damage, teamDamage }
}

function timelineOf(match: Match): ReplayTimelineInput {
  const hits = (match.hits ?? []).map((hit) => hitEvent(hit, false))
  const teamHits = (match.teamHits ?? []).map((hit) => hitEvent(hit, true))
  const kos = (match.kos ?? []).map(([step, player]) => ({ step, type: 'ko', player }))

  return {
    stepMs: 16,
    startStep: 0,
    endStep: 2000,
    events: [...hits, ...teamHits, ...kos].sort((left, right) => left.step - right.step),
    positions: { every: 1, slots: [] },
    state: [1, 2].map((slot) => ({
      slot,
      animation: [],
      weapon: [[0, 'Sword']],
      hitstun: match.hitstun?.[slot] ?? [],
    })),
    animations: [],
    casts: castsOf(match.casts),
  }
}

function startersOf(match: Match, slot = 1): FollowUpNode[] {
  const swings = readSwings(timelineOf(match), players)

  if (!swings) {
    throw new Error('expected casts')
  }

  return readStarters(swings, slot)
}

// slight at 100 with its phases, landing at 105
const slightCasts: CastRow[] = [
  [100, 1, 'SwordSide'],
  [104, 1, 'SwordSideHit', 0],
]

const slightHit: HitRow = [105, 1, 2, 'SwordSideHit', 12]

describe('readPresses', () => {
  test('a move and its chained phases are one press', () => {
    const casts = castsOf([
      [10, 1, 'OrbNeutral'],
      [14, 1, 'OrbNeutralCombo', 0],
      [20, 1, 'OrbNeutralHit', 1],
      [40, 1, 'OrbAir'],
    ])

    const presses = readPresses(casts)

    expect(presses.map((press) => [press.code, press.step])).toEqual([
      ['nlight', 10],
      ['nair', 40],
    ])

    expect([...(presses[0]?.moves ?? [])]).toEqual(['OrbNeutral', 'OrbNeutralCombo', 'OrbNeutralHit'])
  })

  test('a chained cast that is another move is a press of its own', () => {
    const casts = castsOf([
      [10, 1, 'GreatswordNeutral'],
      [22, 1, 'GreatswordNSBridge', 0],
      [30, 1, 'GreatswordNSBridgeHit', 1],
    ])

    expect(readPresses(casts).map((press) => press.code)).toEqual(['nlight', 'sbridge'])
  })

  test('a signature that casts a part of itself apart is still one press', () => {
    const pressed = 0x80_0000

    const casts = castsOf([
      [10, 1, 'CannonSmashDownBrute'],
      [30, 1, 'CannonSmashDown2Brute', 0],
      [31, 1, 'CannonSmashDownBGBrute'],
      [90, 1, 'CannonSmashDownBrute'],
    ]).map((cast) => (cast.move === 'CannonSmashDownBrute' ? { ...cast, flags: pressed } : cast))

    const presses = readPresses(casts)

    expect(presses.map((press) => [press.code, press.step])).toEqual([
      ['dsig', 10],
      ['dsig', 90],
    ])

    expect(presses[0]?.moves.has('CannonSmashDownBGBrute')).toBe(true)
  })

  test('dashes, jumps and a weapon in flight are no presses', () => {
    const casts = castsOf([
      [10, 1, 'DashCloud'],
      [12, 1, 'JumpCloud1'],
      [30, 1, 'SwordThrownCombo1'],
      [31, 1, 'SwordThrown', 2],
    ])

    expect(readPresses(casts)).toEqual([])
  })
})

describe('readLandings', () => {
  test('two attacks that clash each land the last one their player swung', () => {
    const presses = readPresses(
      castsOf([
        [10, 1, 'ScytheAirSide'],
        [100, 2, 'OrbNeutral'],
        [104, 1, 'ScytheSide'],
        [112, 1, 'ChargeThrow'],
      ]),
    )

    const clash = { move: 'ClashLight', weapon: 'null', isOnTeammate: false, at: { x: 0, y: 0 } }

    const landings = readLandings(presses, [
      { ...clash, step: 115, attacker: 1, target: 2, damage: 9 },
      { ...clash, step: 115, attacker: 2, target: 1, damage: 10 },
    ])

    expect([...landings].map(([press, landing]) => [press.player, press.code, landing.damage])).toEqual([
      [1, 'slight', 9],
      [2, 'nlight', 10],
    ])
  })
})

describe('readStarters', () => {
  test('a starter counts its swings in neutral and the ones that landed', () => {
    const [slight] = startersOf({
      casts: [...slightCasts, [400, 1, 'SwordSide'], [404, 1, 'SwordSideMiss', 2]],
      hits: [slightHit],
    })

    expect(slight).toMatchObject({ code: 'slight', weapon: 'Sword', tries: 2, landed: 1, damageFrom: 12 })
    expect(slight?.startsMs).toEqual([105 * 16])
  })

  test('an attack pressed after a landed one is its follow-up, true while the target is still stunned', () => {
    const [slight] = startersOf({
      casts: [...slightCasts, [120, 1, 'SwordAirSide'], [150, 1, 'SwordAir']],
      hits: [slightHit, [125, 1, 2, 'SwordAirSide', 14]],
      hitstun: {
        2: [
          [105, true],
          [130, false],
        ],
      },
    })

    const [sair] = slight?.children ?? []

    expect(slight).toMatchObject({ landed: 1, damageFrom: 26, stringDamage: 26 })
    expect(sair).toMatchObject({ code: 'sair', tries: 1, landed: 1, trueLinks: 1, damageFrom: 14, stringDamage: 26 })
    expect(sair?.children[0]).toMatchObject({ code: 'nair', tries: 1, landed: 0 })
  })

  test('a follow-up that lands after the stun ran out is no true link', () => {
    const [slight] = startersOf({
      casts: [...slightCasts, [150, 1, 'SwordAirSide']],
      hits: [slightHit, [155, 1, 2, 'SwordAirSide', 14]],
      hitstun: {
        2: [
          [105, true],
          [130, false],
        ],
      },
    })

    expect(slight?.children[0]).toMatchObject({ landed: 1, trueLinks: 0 })
  })

  test('a press after the reset gap starts over', () => {
    const starters = startersOf({ casts: [...slightCasts, [300, 1, 'SwordAirSide']], hits: [slightHit] })

    expect(starters.map((starter) => [starter.code, starter.tries, starter.landed, starter.children.length])).toEqual([
      ['slight', 1, 1, 0],
      ['sair', 1, 0, 0],
    ])
  })

  test('being hit ends the string', () => {
    const [slight] = startersOf({
      casts: [...slightCasts, [112, 2, 'SwordNeutral'], [140, 1, 'SwordAirSide']],
      hits: [slightHit, [115, 2, 1, 'SwordNeutral', 9]],
    })

    expect(slight).toMatchObject({ landed: 1, stringDamage: 12, kos: 0 })
    expect(slight?.children).toEqual([])
  })

  test('a KO goes to every move of the string, and a swing after the killing hit is no follow-up', () => {
    const [slight] = startersOf({
      casts: [...slightCasts, [120, 1, 'SwordAirSide'], [150, 1, 'SwordAir']],
      hits: [slightHit, [125, 1, 2, 'SwordAirSide', 14]],
      kos: [[170, 2]],
    })

    const [sair] = slight?.children ?? []

    expect([slight?.kos, sair?.kos]).toEqual([1, 1])
    expect(sair?.children).toEqual([])
  })

  test('a hit on a teammate lands nothing', () => {
    const [slight] = startersOf({ casts: slightCasts, teamHits: [slightHit] })

    expect(slight).toMatchObject({ tries: 1, landed: 0 })
  })

  test('a replay without casts has nothing to read', () => {
    expect(readSwings({ ...timelineOf({ casts: [] }), casts: null }, players)).toBeNull()
  })
})

function nodeOf(code: string, counts: Partial<FollowUpNode>, children: FollowUpNode[] = []): FollowUpNode {
  return {
    key: `Sword.${code}`,
    weapon: 'Sword',
    code,
    tries: 0,
    landed: 0,
    trueLinks: 0,
    damageFrom: 0,
    stringDamage: 0,
    kos: 0,
    startsMs: [],
    children,
    ...counts,
  }
}

// slight landed 5 of 9: sair after it 3 times (2 landed, 1 true, 1 went on to a killing nsig), dlight once and
// missed, and once nothing
const sair = nodeOf('sair', { tries: 3, landed: 2, trueLinks: 1, stringDamage: 60, kos: 1 }, [
  nodeOf('nsig', { tries: 1, landed: 1, stringDamage: 55, kos: 1 }),
])

const slight = nodeOf('slight', { tries: 9, landed: 5, stringDamage: 120, kos: 1 }, [
  sair,
  nodeOf('dlight', { tries: 1 }),
])

test('the starter that landed most comes first, and one that never landed is left out', () => {
  const [dair, rec] = [nodeOf('dair', { tries: 9, landed: 2 }), nodeOf('rec', { tries: 12 })]

  expect(landedStartersOf([rec, dair, slight]).map((starter) => starter.code)).toEqual(['slight', 'dair'])
})

describe('topStringsOf', () => {
  test('names the string landed most and the one that did most', () => {
    const top = topStringsOf([slight])

    expect(top.mostUsed).toMatchObject({ codes: ['slight', 'sair'], count: 2, damage: 30 })
    expect(top.mostDamage).toMatchObject({ codes: ['slight', 'sair', 'nsig'], count: 1, damage: 55, kos: 1 })
  })

  test('a string landed once is not the most used', () => {
    expect(
      topStringsOf([nodeOf('slight', { tries: 1, landed: 1 }, [nodeOf('sair', { tries: 1, landed: 1 })])]).mostUsed,
    ).toBeNull()
  })

  test('a lone hit is no string', () => {
    expect(topStringsOf([nodeOf('slight', { tries: 3, landed: 3 })])).toEqual({ mostUsed: null, mostDamage: null })
  })
})

describe('layoutStrands', () => {
  const sizes = { runWidth: 20, curveWidth: 30, endWidth: 30, tailWidth: 100, rowHeight: 26, pitch: 5 }
  const layout = layoutStrands(slight, sizes, () => 80)
  const kinds = (kind: string) => layout.strands.filter((strand) => strand.kind === kind).length

  test('draws one strand per string and one link per try', () => {
    expect(layout.moves.map((move) => [move.codes.join('>'), move.x])).toEqual([
      ['slight', 0],
      ['slight>sair', 130],
      ['slight>sair>nsig', 260],
      ['slight>dlight', 130],
    ])

    expect(kinds('missed')).toBe(2)
    expect(kinds('broken')).toBe(2)
    // 8 runs after the names, the true link to sair, and a string each that went no further than slight and sair
    expect(kinds('whole')).toBe(11)
  })

  test('the strings that stopped get a place under the follow-ups', () => {
    expect(layout.ends).toEqual([
      { x: 360, y: 13, kos: 1, resets: null },
      { x: 260, y: 39, kos: 0, resets: 1 },
      { x: 130, y: 91, kos: 0, resets: 1 },
    ])

    expect(layout.height).toBe(104)
    expect(layout.width).toBe(390)
  })
})

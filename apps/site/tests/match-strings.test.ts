import { describe, expect, test } from 'bun:test'
import type { ReplayCast, ReplayTimelineInput } from '@brawltome/replay-core'
import { matchPlayersOf } from '../src/components/match/match-players'
import { clipOfRun } from '../src/components/match/page/clips/clip'
import { readMatchStory } from '../src/components/match/page/match-story'
import { readPresses } from '../src/components/match/page/replay/presses'
import type { Swings } from '../src/components/match/page/replay/swings'
import { readSwings } from '../src/components/match/page/replay/swings'
import type { FollowUpNode } from '../src/components/match/page/strings/follow-up-node'
import { emptyNode } from '../src/components/match/page/strings/follow-up-node'
import { landedStartersOf, readStarters } from '../src/components/match/page/strings/follow-up-tree'
import { layoutStrands } from '../src/components/match/page/strings/strand-layout'
import type { StringRun } from '../src/components/match/page/strings/string-run'
import { readTeamKoMatch } from './match-fixtures'

type CastRow = [step: number, player: number, move: string, parent?: number]

// the game marks the casts a button started
const pressedFlag = 0x80_0000
const isEffect = /Close$|SGround$|Fx$|BG/

function isButton([, , move, parent]: CastRow): boolean {
  return (parent === undefined && !isEffect.test(move) && !move.startsWith('ChargeThrow')) || move.endsWith('Bridge')
}

function castsOf(rows: CastRow[]): ReplayCast[] {
  return rows.map((row) => {
    const [step, player, move, parent] = row
    const flags = isButton(row) ? pressedFlag : 0

    return { step, player, move, powerId: 0, flags, exhausted: false, parent: parent ?? null }
  })
}

type HitRow = [step: number, attacker: number, target: number, move: string, damage: number, weapon?: string]
type Hitstun = Array<[number, boolean]>

type Match = {
  casts: CastRow[]
  hits?: HitRow[]
  // by whom, when it wasn't player 1
  kos?: Array<[step: number, player: number, killer?: number | null]>
  hitstun?: Record<number, Hitstun>
  teamHits?: HitRow[]
  throws?: Array<[step: number, player: number, weapon: string]>
}

// 1 and 4 play against 2 and 3
const players = [
  { slot: 1, side: 1 },
  { slot: 2, side: 2 },
  { slot: 3, side: 2 },
  { slot: 4, side: 1 },
]

function hitEvent([step, attacker, target, move, damage, weapon = 'Sword']: HitRow, teamDamage: boolean) {
  return { step, type: 'hit', attacker, target, move, weapon, damage, teamDamage }
}

function timelineOf(match: Match): ReplayTimelineInput {
  const hits = (match.hits ?? []).map((hit) => hitEvent(hit, false))
  const teamHits = (match.teamHits ?? []).map((hit) => hitEvent(hit, true))
  const kos = (match.kos ?? []).map(([step, player, killer = 1]) => ({ step, type: 'ko', player, killer }))
  const throws = (match.throws ?? []).map(([step, player, weapon]) => ({ step, type: 'throw', player, weapon }))

  return {
    stepMs: 16,
    startStep: 0,
    endStep: 2000,
    events: [...hits, ...teamHits, ...kos, ...throws].sort((left, right) => left.step - right.step),
    positions: { every: 1, slots: [] },
    state: [1, 2, 3, 4].map((slot) => ({
      slot,
      animation: [],
      weapon: [[0, 'Sword']],
      hitstun: match.hitstun?.[slot] ?? [],
    })),
    animations: [],
    casts: castsOf(match.casts),
  }
}

function swingsOf(match: Match): Swings {
  const swings = readSwings(timelineOf(match), players)

  if (!swings) {
    throw new Error('expected casts')
  }

  return swings
}

function startersOf(match: Match, slot = 1): FollowUpNode[] {
  return readStarters(swingsOf(match), slot)
}

const pressesOf = (casts: CastRow[]) => readPresses(timelineOf({ casts }))

// sLight at 100 with its phases, landing at 105
const slightCasts: CastRow[] = [
  [100, 1, 'SwordSide'],
  [104, 1, 'SwordSideHit', 0],
]

const slightHit: HitRow = [105, 1, 2, 'SwordSideHit', 12]

describe('readPresses', () => {
  test('a move and its chained phases are one press', () => {
    const presses = pressesOf([
      [10, 1, 'OrbNeutral'],
      [14, 1, 'OrbNeutralCombo', 0],
      [20, 1, 'OrbNeutralHit', 1],
      [40, 1, 'OrbAir'],
    ])

    expect(presses.map((press) => [press.code, press.step])).toEqual([
      ['nLight', 10],
      ['nAir', 40],
    ])
  })

  test('a chained cast that is another move is a press of its own', () => {
    const presses = pressesOf([
      [10, 1, 'GreatswordNeutral'],
      [22, 1, 'GreatswordNSBridge', 0],
      [30, 1, 'GreatswordNSBridgeHit', 1],
    ])

    expect(presses.map((press) => press.code)).toEqual(['nLight', 'sLight'])
  })

  test('what a move sets off by itself is no press', () => {
    const presses = pressesOf([
      [10, 1, 'CannonSmashDownBrute'],
      [30, 1, 'CannonSmashDown2Brute', 0],
      [31, 1, 'CannonSmashDownBGBrute'],
      [90, 1, 'GreatswordAirSide'],
      [94, 1, 'GreatswordAirSGround'],
      [130, 1, 'GreatswordAirDown'],
      [136, 1, 'GreatswordAirDStanceClose'],
      [137, 1, 'GreatswordAirDBGFX'],
    ])

    expect(presses.map((press) => press.code)).toEqual(['dSig', 'sAir', 'dAir'])
  })

  test('an attack that joins or splits the chakrams is a press of that attack', () => {
    const presses = pressesOf([
      [10, 1, 'ChakramModeSwapSide'],
      [60, 1, 'ChakramModeSwapAirDown'],
    ])

    expect(presses.map((press) => press.code)).toEqual(['sLight', 'dAir'])
  })

  test('dashes, jumps and a weapon in flight are no presses', () => {
    const casts: CastRow[] = [
      [10, 1, 'DashCloud'],
      [12, 1, 'JumpCloud1'],
      [30, 1, 'SwordThrownCombo1'],
      [31, 1, 'SwordThrown', 2],
    ]

    expect(pressesOf(casts)).toEqual([])
  })

  test('a throw is one press of what left the hand, a weapon or an item', () => {
    const throwing: Match = {
      casts: [
        [10, 1, 'ChargeThrow'],
        [11, 1, 'ChargeThrowCombo', 0],
        [90, 1, 'ChargeThrow'],
        [91, 1, 'ChargeThrowCombo', 2],
      ],
      throws: [
        [20, 1, 'Sword'],
        [101, 1, 'SpikeBall'],
      ],
    }

    expect(readPresses(timelineOf(throwing)).map((press) => [press.code, press.weapon])).toEqual([
      ['Throw', 'Sword'],
      ['Throw', 'SpikeBall'],
    ])
  })
})

describe('readSwings', () => {
  const landed = (match: Match) =>
    [...swingsOf(match).landings].map(([press, landing]) => [press.player, press.code, landing.damage])

  test('two attacks that clash each land the last one their player swung', () => {
    const casts: CastRow[] = [
      [10, 1, 'SwordAirSide'],
      [100, 2, 'SwordNeutral'],
      [104, 1, 'SwordSide'],
      [112, 1, 'ChargeThrow'],
    ]

    const hits: HitRow[] = [
      [115, 1, 2, 'ClashLight', 9, 'null'],
      [115, 2, 1, 'ClashLight', 10, 'null'],
    ]

    expect(landed({ casts, hits })).toEqual([
      [1, 'sLight', 9],
      [2, 'nLight', 10],
    ])
  })

  test('what a move sets off lands the move', () => {
    const casts: CastRow[] = [
      [100, 1, 'SwordAirDown'],
      [106, 1, 'SwordAirDStanceClose'],
    ]

    expect(landed({ casts, hits: [[108, 1, 2, 'SwordAirDStanceClose', 14]] })).toEqual([[1, 'dAir', 14]])
  })

  test('a thrown weapon or item lands its throw, also after another attack', () => {
    const casts: CastRow[] = [
      [10, 1, 'ChargeThrow'],
      [60, 1, 'ChargeThrow'],
      [80, 1, 'SwordSide'],
    ]

    const throws: Match['throws'] = [
      [20, 1, 'RocketLance'],
      [70, 1, 'SpikeBall'],
    ]

    const hits: HitRow[] = [
      [90, 1, 2, 'LanceThrown', 8, 'ThrowLance'],
      [95, 1, 2, 'SpikeBallThrown', 10, 'SpikeBall'],
    ]

    const { landings } = swingsOf({ casts, throws, hits })

    expect([...landings].map(([press, { damage }]) => [press.weapon, damage])).toEqual([
      ['RocketLance', 8],
      ['SpikeBall', 10],
    ])
  })

  test('damage nobody pressed for is still there', () => {
    const { landings, blows } = swingsOf({
      casts: [[400, 1, 'SwordSide']],
      hits: [[90, 1, 2, 'SpawnBotFlyby', 15, 'SpawnBotFlyby']],
    })

    expect(landings.size).toBe(0)
    expect(blows).toMatchObject([{ attacker: 1, target: 2, damage: 15, press: null }])
  })

  test('a move that hits two enemies keeps the steps and the damage on each', () => {
    const { landings } = swingsOf({
      casts: slightCasts,
      hits: [slightHit, [107, 1, 3, 'SwordSideHit', 10], [109, 1, 2, 'SwordSideHit', 3]],
    })

    const [landing] = landings.values()

    expect(landing).toMatchObject({ step: 105, lastStep: 109, damage: 25 })

    expect(landing?.blows).toMatchObject([
      { target: 2, step: 105, lastStep: 109, damage: 15 },
      { target: 3, step: 107, lastStep: 107, damage: 10 },
    ])
  })

  test('a replay without casts has nothing to read', () => {
    expect(readSwings({ ...timelineOf({ casts: [] }), casts: null }, players)).toBeNull()
  })
})

describe('readStarters', () => {
  test('a starter counts its swings in neutral and the ones that landed', () => {
    const [sLight] = startersOf({
      casts: [...slightCasts, [400, 1, 'SwordSide'], [404, 1, 'SwordSideMiss', 2]],
      hits: [slightHit],
    })

    expect(sLight).toMatchObject({ code: 'sLight', weapon: 'Sword', tries: 2, landed: 1, damageFrom: 12 })
    expect(sLight?.runs.map((run) => run.startMs)).toEqual([105 * 16])
  })

  test('an attack pressed after a landed one is its follow-up, true while the target is still stunned', () => {
    const [sLight] = startersOf({
      casts: [...slightCasts, [120, 1, 'SwordAirSide'], [150, 1, 'SwordAir']],
      hits: [slightHit, [125, 1, 2, 'SwordAirSide', 14]],
      hitstun: {
        2: [
          [105, true],
          [130, false],
        ],
      },
    })

    const [sAir] = sLight?.children ?? []

    expect(sLight).toMatchObject({ landed: 1, damageFrom: 26, stringDamage: 26 })
    expect(sAir).toMatchObject({ code: 'sAir', tries: 1, landed: 1, trueLinks: 1, damageFrom: 14, stringDamage: 26 })
    expect(sAir?.children[0]).toMatchObject({ code: 'nAir', tries: 1, landed: 0 })
  })

  test('a press after the reset gap starts over', () => {
    const starters = startersOf({ casts: [...slightCasts, [300, 1, 'SwordAirSide']], hits: [slightHit] })

    expect(starters.map((starter) => [starter.code, starter.tries, starter.landed, starter.children.length])).toEqual([
      ['sLight', 1, 1, 0],
      ['sAir', 1, 0, 0],
    ])
  })

  test('a hit after the reset gap starts over, though it was pressed inside it', () => {
    const lands = (step: number) =>
      startersOf({
        casts: [...slightCasts, [180, 1, 'SwordAirSide']],
        hits: [slightHit, [step, 1, 2, 'SwordAirSide', 14]],
      }).map((starter) => [starter.code, starter.stringDamage])

    expect(lands(195)).toEqual([['sLight', 26]])

    expect(lands(196)).toEqual([
      ['sAir', 14],
      ['sLight', 12],
    ])
  })

  test('an attack before a thrown item landed is no follow-up to it', () => {
    const throwing: Match = {
      casts: [
        [10, 1, 'ChargeThrow'],
        [60, 1, 'SwordAirSide'],
        [100, 1, 'SwordSide'],
      ],
      throws: [[20, 1, 'SpikeBall']],
      hits: [
        [80, 1, 2, 'SpikeBallThrown', 10, 'SpikeBall'],
        [105, 1, 2, 'SwordSideHit', 12],
      ],
    }

    const starters = startersOf(throwing)

    expect(starters.map((starter) => [starter.code, starter.landed, starter.stringDamage])).toEqual([
      ['Throw', 1, 22],
      ['sAir', 0, 0],
    ])

    expect(starters[0]?.children.map((child) => child.code)).toEqual(['sLight'])
  })

  test('being hit ends the string, also in a trade', () => {
    const afterHitAt = (step: number) =>
      startersOf({
        casts: [[98, 2, 'SwordNeutral'], ...slightCasts.slice(0, 1), [140, 1, 'SwordAirSide']],
        hits: [slightHit, [step, 2, 1, 'SwordNeutral', 9], [145, 1, 2, 'SwordAirSide', 14]],
      }).map((starter) => [starter.code, starter.stringDamage, starter.children.length])

    const apart = [
      ['sAir', 14, 0],
      ['sLight', 12, 0],
    ]

    expect(afterHitAt(115)).toEqual(apart)
    expect(afterHitAt(105)).toEqual(apart)
  })

  test('a hit on a teammate lands nothing', () => {
    const [sLight] = startersOf({ casts: slightCasts, teamHits: [slightHit] })

    expect(sLight).toMatchObject({ tries: 1, landed: 0 })
  })
})

describe('a string in a 2v2', () => {
  test('is over when the next hit is on the other enemy', () => {
    const starters = startersOf({
      casts: [...slightCasts, [120, 1, 'SwordAirSide']],
      hits: [slightHit, [125, 1, 3, 'SwordAirSide', 14]],
    })

    expect(starters.map((starter) => [starter.code, starter.stringDamage, starter.children.length])).toEqual([
      ['sAir', 14, 0],
      ['sLight', 12, 0],
    ])
  })

  test('goes on with either of two enemies one move hit, with the damage on both', () => {
    const [sLight] = startersOf({
      casts: [...slightCasts, [120, 1, 'SwordAirSide']],
      hits: [slightHit, [106, 1, 3, 'SwordSideHit', 11], [125, 1, 3, 'SwordAirSide', 14]],
    })

    expect(sLight).toMatchObject({ code: 'sLight', stringDamage: 37 })
    expect(sLight?.children).toMatchObject([{ code: 'sAir', landed: 1, stringDamage: 37 }])
    expect(sLight?.runs).toMatchObject([{ targets: [2, 3], damage: 37 }])
  })
})

describe('a follow-up', () => {
  const nairAt = (step: number, hitstun: Record<number, Hitstun>, hits: HitRow[] = []) => {
    const [sLight] = startersOf({
      casts: [...slightCasts, [step - 5, 1, 'SwordAir']],
      hits: [slightHit, ...hits, [step, 1, 2, 'SwordAir', 10]],
      hitstun,
    })

    return sLight?.children[0]
  }

  test('is true up to two steps after the stun ended, as a dodge takes that long', () => {
    const stun: Record<number, Hitstun> = {
      2: [
        [105, true],
        [130, false],
      ],
    }

    expect(nairAt(132, stun)).toMatchObject({ landed: 1, trueLinks: 1 })
    expect(nairAt(133, stun)).toMatchObject({ landed: 1, trueLinks: 0 })
  })

  test('is not true by the stun it causes itself, which can begin before its hit is counted', () => {
    const stun: Record<number, Hitstun> = {
      2: [
        [105, true],
        [130, false],
        [148, true],
        [170, false],
      ],
    }

    expect(nairAt(150, stun)).toMatchObject({ landed: 1, trueLinks: 0 })
  })

  test('is true by the stun of the enemy it hit, not of the other one', () => {
    const stun: Record<number, Hitstun> = {
      2: [
        [105, true],
        [120, false],
      ],
      3: [
        [105, true],
        [170, false],
      ],
    }

    expect(nairAt(150, stun, [[105, 1, 3, 'SwordSideHit', 12]])).toMatchObject({ landed: 1, trueLinks: 0 })
  })
})

describe('a KO', () => {
  const casts: CastRow[] = [...slightCasts, [120, 1, 'SwordAirSide'], [150, 1, 'SwordAir']]
  const hits: HitRow[] = [slightHit, [125, 1, 2, 'SwordAirSide', 14]]

  test('goes to every move of the string, and a swing after the killing hit is no follow-up', () => {
    const [sLight] = startersOf({ casts, hits, kos: [[170, 2]] })
    const [sAir] = sLight?.children ?? []

    expect([sLight?.kos, sAir?.kos]).toEqual([1, 1])
    expect(sAir?.children).toEqual([])
  })

  test('counts long after the last hit, as it does everywhere on the page', () => {
    const [sLight] = startersOf({ casts: casts.slice(0, 3), hits, kos: [[400, 2]] })

    expect(sLight?.runs).toMatchObject([{ kos: [{ victim: 2, timeMs: 6400 }] }])
  })

  test('counts for each of two enemies one string took out', () => {
    const [sLight] = startersOf({
      casts: slightCasts,
      hits: [slightHit, [105, 1, 3, 'SwordSideHit', 12]],
      kos: [
        [160, 3],
        [170, 2],
      ],
    })

    expect(sLight?.kos).toBe(2)

    expect(sLight?.runs[0]?.kos).toEqual([
      { victim: 3, timeMs: 2560 },
      { victim: 2, timeMs: 2720 },
    ])
  })

  test('goes to nobody else, whether a teammate took it or the player fell', () => {
    for (const killer of [4, null]) {
      const [sLight] = startersOf({ casts, hits, kos: [[170, 2, killer]] })

      expect(sLight?.kos).toBe(0)
      expect(sLight?.children[0]?.children).toMatchObject([{ code: 'nAir', tries: 1, landed: 0 }])
    }
  })
})

describe('the strings of a real 2v2', () => {
  const { insights, timeline } = readTeamKoMatch()
  const story = readMatchStory(insights)
  const swings = readSwings(timeline, story.players)

  if (!swings) {
    throw new Error('the fixture has casts')
  }

  const runsOf = (starters: FollowUpNode[]): StringRun[] => starters.flatMap((starter) => starter.runs)

  test.each([1, 2, 3, 4])('add up to what the insights say of player %d', (slot) => {
    const runs = runsOf(readStarters(swings, slot))
    const own = matchPlayersOf(insights).find((player) => player.slot === slot)
    const attacks = swings.presses.filter((press) => press.player === slot && press.code !== 'Throw')
    const openings = story.openings.filter((opening) => opening.attacker === slot)
    const kos = story.kos.filter((ko) => ko.killer === slot && !ko.isByTeammate)

    expect(attacks).toHaveLength(own?.insight.oddities.swings ?? -1)
    expect(attacks.filter((press) => swings.landings.has(press))).toHaveLength(own?.insight.oddities.swingsHit ?? -1)
    expect(runs.reduce((sum, run) => sum + run.damage, 0)).toBeCloseTo(own?.player.damageDealt ?? -1, 0)
    expect(runs.flatMap((run) => run.kos)).toHaveLength(kos.length)

    // every string begins one of the insights' openings
    for (const run of runs) {
      expect(openings.some(({ startMs, target }) => startMs === run.startMs && run.targets.includes(target))).toBe(true)
    }
  })

  test('play as clips that say the same as the string', () => {
    for (const run of runsOf(readStarters(swings, 2))) {
      const clip = clipOfRun(story, run)

      expect(clip).toMatchObject({ startMs: run.startMs, damage: run.damage, slots: [2, ...run.targets] })
      expect(clip.endMs).toBe(run.kos.at(-1)?.timeMs ?? run.endMs)
      expect(clip.ko?.killer ?? null).toBe(run.kos.length > 0 ? 2 : null)
    }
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
    runs: [],
    children,
    ...counts,
  }
}

// sLight landed 5 of 9: sAir after it 3 times (2 landed, 1 true, 1 went on to a killing nSig), dLight once and
// missed, and once nothing
const sAir = nodeOf('sAir', { tries: 3, landed: 2, trueLinks: 1, stringDamage: 60, kos: 1 }, [
  nodeOf('nSig', { tries: 1, landed: 1, stringDamage: 55, kos: 1 }),
])

const sLight = nodeOf('sLight', { tries: 9, landed: 5, stringDamage: 120, kos: 1 }, [
  sAir,
  nodeOf('dLight', { tries: 1 }),
])

test('the starter that landed most comes first, and one that never landed is left out', () => {
  const [dAir, rec] = [nodeOf('dAir', { tries: 9, landed: 2 }), nodeOf('rec', { tries: 12 })]

  expect(landedStartersOf([rec, dAir, sLight]).map((starter) => starter.code)).toEqual(['sLight', 'dAir'])
})

describe('layoutStrands', () => {
  const sizes = { runWidth: 20, curveWidth: 30, endWidth: 30, tailWidth: 100, rowHeight: 26, pitch: 5 }
  const layout = layoutStrands(sLight, sizes, () => 80)
  const strandsThat = (hasLanded: boolean) => layout.strands.filter((strand) => strand.hasLanded === hasLanded)

  test('keeps no room for the icon of a thing that has none', () => {
    const iconOf = (weapon: string) =>
      layoutStrands(emptyNode(weapon, 'Throw'), sizes, () => 40).moves[0]?.hasWeaponIcon

    expect(iconOf('ThrowAxe')).toBe(true)
    expect(iconOf('StickyBomb')).toBe(true)
    expect(iconOf('TablePiece1')).toBe(false)
  })

  test('draws one strand per string and one link per try', () => {
    expect(layout.moves.map((move) => [move.codes.join('>'), move.x])).toEqual([
      ['sLight', 0],
      ['sLight>sAir', 130],
      ['sLight>sAir>nSig', 260],
      ['sLight>dLight', 130],
    ])

    expect(strandsThat(false)).toHaveLength(2)
    // 8 runs after the names, 3 links that landed, and a string each that went no further than sLight and sAir
    expect(strandsThat(true)).toHaveLength(13)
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

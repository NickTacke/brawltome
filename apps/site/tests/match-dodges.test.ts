import { describe, expect, test } from 'bun:test'
import type { DodgeEvent, DodgeSource } from '../src/components/match/page/below/dodge-facts'
import { lostInAirAt } from '../src/components/match/page/below/dodge-facts'
import { countPart, groupWords, isInGroup, sideOf, wayWords } from '../src/components/match/page/below/dodge-parts'
import { readRows, tellPart } from '../src/components/match/page/below/dodge-rows'
import { bodyWidth, wayOf } from '../src/components/match/page/below/dodge-ways'
import { cameOf } from '../src/components/match/page/below/dodge-words'
import type { Dodge } from '../src/components/match/page/below/dodges'
import { endOf } from '../src/components/match/page/below/dodges'
import { costWord } from '../src/components/match/page/below/way-counts'
import { countSaid } from '../src/components/match/page/below/ways-props'

type Fall = { dodgeSteps: number[]; landsAt?: number; lostAt?: number; hitAt?: number }

// one player who dodges in the air, and then lands or loses the stock
function fallOf({ dodgeSteps, landsAt, lostAt, hitAt }: Fall): DodgeSource {
  const dodges = dodgeSteps.map((step) => ({ step, type: 'dodge', player: 1, kind: 'StandardUp', direction: 'up' }))
  const lost = lostAt === undefined ? [] : [{ step: lostAt, type: 'ko', player: 1 }]

  const launches = hitAt === undefined ? [] : [{ step: hitAt, attacker: 2, victim: 1 }]

  const inAir =
    landsAt === undefined
      ? [[0, true]]
      : [
          [0, true],
          [landsAt, false],
        ]

  return {
    source: { events: [...dodges, ...lost], state: [{ slot: 1, inAir }], launches },
    timeline: {},
    enemiesOf: () => [2],
  } as unknown as DodgeSource
}

function dodgeAt(step: number): DodgeEvent {
  return { step, type: 'dodge', player: 1, kind: 'StandardUp', direction: 'up', air: true }
}

describe('a stock lost after a dodge', () => {
  test('counts when they never stood on anything again', () => {
    expect(lostInAirAt(fallOf({ dodgeSteps: [100], lostAt: 220 }), dodgeAt(100))).toBe(220)
  })

  test('does not count when they landed first', () => {
    expect(lostInAirAt(fallOf({ dodgeSteps: [100], landsAt: 150, lostAt: 220 }), dodgeAt(100))).toBeNull()
  })

  test('does not count when they landed and no stock was lost', () => {
    expect(lostInAirAt(fallOf({ dodgeSteps: [100], landsAt: 150 }), dodgeAt(100))).toBeNull()
  })

  test('belongs to the last dodge of a fall only', () => {
    const fall = fallOf({ dodgeSteps: [100, 160], lostAt: 220 })

    expect(endOf(fall, dodgeAt(100), 'back', 14)).toBe('nothing')
    expect(endOf(fall, dodgeAt(160), 'back', 14)).toBe('lost')
  })

  test('is a punished dodge when an enemy hit them on their way out', () => {
    const hitAt = (step: number) => fallOf({ dodgeSteps: [100], lostAt: 160, hitAt: step })

    expect(endOf(hitAt(130), dodgeAt(100), 'back', 14)).toBe('hit')
    expect(endOf(hitAt(170), dodgeAt(100), 'back', 14)).toBe('lost')
  })
})

type Hit = { step: number; attacker: number; victim: number }

// one player whose dodge at step 100 is followed by these hits
function hitsAfter(launches: Hit[]): DodgeSource {
  return {
    source: { events: [], state: [{ slot: 1 }], launches },
    timeline: {},
    enemiesOf: (slot: number) => (slot === 1 ? [2] : [1]),
  } as unknown as DodgeSource
}

describe('a dodge made to hit', () => {
  const chase = { ...dodgeAt(100), kind: 'FastRight', direction: 'right' }
  const own = { step: 120, attacker: 1, victim: 2 }

  test('landed when their own hit came and nobody hit them', () => {
    expect(endOf(hitsAfter([own]), chase, 'chase', 19)).toBe('worked')
  })

  test('landed when their own hit came before an enemy hit them', () => {
    expect(endOf(hitsAfter([own, { step: 150, attacker: 2, victim: 1 }]), chase, 'chase', 19)).toBe('worked')
  })

  test('was punished when an enemy hit them before their own hit came', () => {
    expect(endOf(hitsAfter([{ step: 110, attacker: 2, victim: 1 }, own]), chase, 'chase', 19)).toBe('hit')
  })

  test('came to nothing when neither hit', () => {
    expect(endOf(hitsAfter([]), chase, 'chase', 19)).toBe('nothing')
  })
})

function dodge(way: Dodge['way'], end: Dodge['end'], index: number): Dodge {
  return {
    key: `dodge-${index}`,
    slot: 1,
    step: index,
    timeMs: index,
    reason: 'other',
    end,
    hitBy: null,
    enemy: 2,
    way,
  }
}

describe('in and out', () => {
  test('is told from where the enemy stands, not from left and right', () => {
    expect(wayOf('left', 500, 0)).toBe('in')
    expect(wayOf('right', 500, 0)).toBe('out')
    expect(wayOf('right', 0, 500)).toBe('in')
    expect(wayOf('left', 0, 500)).toBe('out')
  })

  test('keeps up and down beside it for a dodge that went both ways', () => {
    expect(wayOf('up-left', 500, 0)).toBe('up-in')
    expect(wayOf('down-right', 500, 0)).toBe('down-out')
  })

  test('leaves a dodge with no side as the game names it, and empty is on the spot', () => {
    expect(wayOf('up', 500, 0)).toBe('up')
    expect(wayOf('down', 500, 0)).toBe('down')
    expect(wayOf('', 500, 0)).toBe('spot')
  })

  test('is out to either side from on top of the enemy, with less than a body between them', () => {
    expect(wayOf('left', 500, 500 - bodyWidth + 1)).toBe('out')
    expect(wayOf('right', 500, 500 - bodyWidth + 1)).toBe('out')
    expect(wayOf('up-right', 500, 500 + bodyWidth - 1)).toBe('up-out')
    expect(wayOf('left', 500, 500 - bodyWidth)).toBe('in')
  })

  test('is out when no enemy is in play', () => {
    expect(wayOf('left', 500, null)).toBe('out')
  })
})

describe('where a player’s dodges went', () => {
  const dodges = [
    dodge('in', 'worked', 1),
    dodge('up-in', 'hit', 2),
    dodge('down-in', 'nothing', 3),
    dodge('up-out', 'worked', 4),
    dodge('spot', 'lost', 5),
    dodge('up', 'worked', 6),
  ]

  test('counts a diagonal with its side, so a side is its three ways together', () => {
    expect(sideOf('up-in')).toBe('towards')
    expect(sideOf('down-out')).toBe('away')
    expect(sideOf('up')).toBeNull()
    expect(sideOf('spot')).toBeNull()
    expect(countPart('towards', dodges).dodges).toHaveLength(3)
    expect(countPart('towards', dodges)).toMatchObject({ punished: 1, lost: 0 })
    expect(countPart('away', dodges).dodges).toHaveLength(1)
    expect(isInGroup('towards', 'in')).toBe(true)
    expect(isInGroup('in', 'up-in')).toBe(false)
    expect(groupWords('away', 'the enemy')).toBe('away from the enemy')
    expect(groupWords('up-in', 'Next')).toBe('up, towards Next')
  })

  test('keeps every way apart, the diagonals too', () => {
    expect(countPart('up-in', dodges)).toMatchObject({ punished: 1, lost: 0 })
    expect(countPart('up-in', dodges).dodges).toHaveLength(1)
    expect(countPart('spot', dodges)).toMatchObject({ punished: 0, lost: 1 })
    expect(countPart('down', dodges).dodges).toEqual([])
  })

  test('puts the costly ones of a way first', () => {
    const twice = [dodge('in', 'worked', 1), dodge('in', 'hit', 2), dodge('in', 'nothing', 3)]

    expect(countPart('in', twice).dodges.map(({ end }) => end)).toEqual(['hit', 'worked', 'nothing'])
  })

  test('reads a way out with one dodge as one dodge', () => {
    const both = { dodges: [dodge('in', 'hit', 1), dodge('in', 'lost', 2)], punished: 1, lost: 1 }

    expect(countSaid(countPart('spot', dodges))).toBe('1 dodge, 1 punished')
    expect(countSaid(countPart('down', dodges))).toBe('0 dodges, none punished')
    expect(countSaid(both)).toBe('2 dodges, all punished')
  })

  test('names one dodge in the words of its part, with up or down before it', () => {
    expect(wayWords('in', 'Next')).toBe('towards Next')
    expect(wayWords('up-out', 'the enemy')).toBe('up, away from the enemy')
    expect(wayWords('spot', 'Next')).toBe('on the spot')
    expect(wayWords('down', null)).toBe('down')
    expect(wayWords('out', null)).toBe('away')
  })

  test('says what the costly ones cost', () => {
    expect(costWord({ punished: 2, lost: 0 })).toBe('punished')
    expect(costWord({ punished: 0, lost: 1 })).toBe('lost the stock')
    expect(costWord({ punished: 1, lost: 1 })).toBe('punished or lost')
    expect(costWord({ punished: 0, lost: 0 })).toBeNull()
  })
})

function made(reason: Dodge['reason'], end: Dodge['end'], index: number, way: Dodge['way'] = 'in'): Dodge {
  return { ...dodge(way, end, index), key: `${reason}-${index}`, reason }
}

describe('the rows of the list', () => {
  const dodges = [
    made('back', 'worked', 1),
    made('back', 'hit', 2),
    made('back', 'lost', 3),
    made('cancel', 'worked', 4),
    made('cancel', 'nothing', 5),
    made('cancel', 'worked', 6),
    made('string', 'hit', 7),
    made('string', 'worked', 8),
    made('other', 'nothing', 9),
    made('chase', 'nothing', 10),
  ]

  const punish = { code: 'dAir', weapon: 'Scythe', attacker: 2 }
  const read = { damageOf: () => 0, punishOf: ({ end }: Dodge) => (end === 'hit' ? punish : null) }
  const rows = readRows(dodges, read)

  test('begin with all dodges, then every reason there is, the one that cost most first', () => {
    expect(rows.map(({ key }) => key)).toEqual(['all', 'back', 'string', 'cancel', 'chase', 'other'])
    expect(rows[0]).toMatchObject({ name: 'All dodges', reason: null, figure: 3, word: 'punished or lost' })
  })

  test('end with the dodges nothing explains, whatever they cost', () => {
    const costly = [
      made('other', 'hit', 1),
      made('other', 'lost', 2),
      made('string', 'hit', 3),
      made('back', 'worked', 4),
    ]

    expect(readRows(costly, read).map(({ key }) => key)).toEqual(['all', 'string', 'back', 'other'])
  })

  test('are none for a player who never dodged', () => {
    expect(readRows([], read)).toEqual([])
  })

  test('say what it cost when it cost something, with the costly dodge first', () => {
    expect(rows[1]).toMatchObject({ figure: 2, word: 'punished or lost', cost: 2 })
    expect(rows[1]?.dodges[0]?.end).toBe('lost')
    expect(rows[1]?.by).toEqual([{ ...punish, count: 1 }])
  })

  test('say what came of it when it cost nothing, and none punished where it had no job', () => {
    expect(rows[3]).toMatchObject({ figure: 2, word: 'landed', cost: 0, by: [] })
    expect(rows[3]?.dodges[0]?.end).toBe('worked')
    expect(rows[5]).toMatchObject({ figure: 0, word: 'punished' })
  })

  test('say that none were punished when nothing came of them either', () => {
    expect(rows[4]).toMatchObject({ key: 'chase', figure: 0, word: 'punished', cost: 0 })
  })

  test('say what the dodges of one way cost, within the row', () => {
    const [all, back] = rows

    expect(back && tellPart(back, countPart('in', back.dodges), 'Next', read)).toMatchObject({
      key: 'back in',
      name: 'Back to the stage, towards Next',
      figure: 2,
      word: 'punished or lost',
    })

    expect(back && tellPart(back, countPart('towards', back.dodges), 'Next', read)).toMatchObject({
      key: 'back towards',
      name: 'Back to the stage, towards Next',
    })

    expect(all && tellPart(all, countPart('up', all.dodges), 'Next', read)).toMatchObject({
      name: 'Up',
      figure: 0,
      word: 'punished',
      by: [],
    })
  })
})

describe('what came of one dodge', () => {
  test('is what it cost, or what it was for', () => {
    expect(cameOf(made('string', 'hit', 1))).toBe('punished')
    expect(cameOf(made('back', 'lost', 2))).toBe('lost the stock')
    expect(cameOf(made('swing', 'worked', 3))).toBe('dodged')
    expect(cameOf(made('back', 'worked', 4))).toBe('got back')
  })

  test('is a miss for one made to hit, and no punish for one with no clear reason', () => {
    expect(cameOf(made('chase', 'nothing', 1))).toBe('missed')
    expect(cameOf(made('cancel', 'nothing', 2))).toBe('missed')
    expect(cameOf(made('other', 'nothing', 3))).toBe('not punished')
  })

  test('is not getting back for one made off the stage that another dodge had to follow', () => {
    expect(cameOf(made('back', 'nothing', 1))).toBe("didn't get back")
  })
})

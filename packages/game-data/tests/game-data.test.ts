import { describe, expect, test } from 'bun:test'
import { getLegendById, getLevelById, legends, resolvePlayerAppearance } from '../index'
import { levels } from '../src/generated/levels'
import { skins } from '../src/generated/skins'

describe('legends', () => {
  test('has at least the expected core legends', () => {
    expect(legends.length).toBeGreaterThanOrEqual(60)
    const bodvar = getLegendById(3)

    expect(bodvar?.heroName).toBe('Viking')
    expect(bodvar?.displayName).toBe('BÖDVAR')
    expect(bodvar?.weaponOne).toBe('Hammer')
    expect(bodvar?.weaponTwo).toBe('Sword')

    expect(getLegendById(17)?.displayName).toBe('RED RAPTOR')

    expect(getLegendById(71)).toMatchObject({
      heroName: 'ActualGladiator',
      displayName: 'AURUS',
      weaponOne: 'Chakram',
      weaponTwo: 'Spear',
    })

    expect(getLegendById(72)).toMatchObject({
      heroName: 'AstroGirl',
      displayName: 'QINGHUA & BAOBAO',
      weaponOne: 'Orb',
      weaponTwo: 'Cannon',
    })

    expect(getLegendById(73)).toMatchObject({
      heroName: 'Oathbreaker',
      displayName: 'MORGWYN',
      weaponOne: 'Greatsword',
      weaponTwo: 'Fists',
    })
  })

  test('unknown id returns undefined', () => {
    expect(getLegendById(99999)).toBeUndefined()
  })
})

describe('levels', () => {
  test('has MishimaDojo (id 223) and SuzakuCastle (id 185)', () => {
    expect(getLevelById(223)?.levelName).toBeTruthy()
    expect(getLevelById(185)?.levelName).toBeTruthy()
    expect(levels.length).toBeGreaterThanOrEqual(50)
  })
})

describe('skin appearances', () => {
  test('resolves an exact crossover with a base legend image fallback', () => {
    const crossover = skins.find((skin) => skin.isCrossover)

    if (!crossover) {
      throw new Error('generated catalog has no crossover skin')
    }

    const appearance = resolvePlayerAppearance(crossover.legendId, crossover.skinId)

    expect(appearance).toEqual({
      kind: 'crossover',
      legendId: 11,
      skinId: 351,
      name: 'King Knight',
      imageUrl: 'https://cms.brawlhalla.com/c/uploads/2021/07/a_Roster_Pose_KingKnightM.png',
      fallbackImageUrl: '/images/legends/avatars/sir%20roland.png',
      diagnostic: null,
    })
  })

  test('uses the base legend for known non-crossovers and unknown skin IDs', () => {
    expect(resolvePlayerAppearance(3, 3)).toEqual({
      kind: 'legend',
      legendId: 3,
      skinId: 3,
      name: 'BÖDVAR',
      imageUrl: '/images/legends/avatars/bodvar.png',
      fallbackImageUrl: '/images/legends/avatars/bodvar.png',
      diagnostic: null,
    })

    expect(resolvePlayerAppearance(3, 2_147_483_647)).toEqual({
      kind: 'legend',
      legendId: 3,
      skinId: 2_147_483_647,
      name: 'BÖDVAR',
      imageUrl: '/images/legends/avatars/bodvar.png',
      fallbackImageUrl: '/images/legends/avatars/bodvar.png',
      diagnostic: { code: 'unknown_skin', legendId: 3, skinId: 2_147_483_647 },
    })
  })

  test('uses neutral output for an unknown legend and diagnoses owner mismatches', () => {
    expect(resolvePlayerAppearance(2_147_483_647, 2_147_483_647)).toEqual({
      kind: 'legend',
      legendId: 2_147_483_647,
      skinId: 2_147_483_647,
      name: 'Legend 2147483647',
      imageUrl: null,
      fallbackImageUrl: null,
      diagnostic: { code: 'unknown_legend', legendId: 2_147_483_647, skinId: 2_147_483_647 },
    })

    const crossover = skins.find((skin) => skin.isCrossover && skin.legendId !== 3)

    if (!crossover) {
      throw new Error('fixture needs a crossover not owned by Bödvar')
    }

    expect(resolvePlayerAppearance(3, crossover.skinId)).toEqual({
      kind: 'legend',
      legendId: 3,
      skinId: crossover.skinId,
      name: 'BÖDVAR',
      imageUrl: '/images/legends/avatars/bodvar.png',
      fallbackImageUrl: '/images/legends/avatars/bodvar.png',
      diagnostic: {
        code: 'skin_legend_mismatch',
        legendId: 3,
        skinId: crossover.skinId,
      },
    })
  })
})

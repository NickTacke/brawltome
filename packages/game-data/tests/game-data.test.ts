import { describe, expect, test } from 'bun:test'
import { getLegendById, legends } from '../index'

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

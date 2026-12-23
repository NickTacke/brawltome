import { describe, expect, test } from 'bun:test'
import { resolveCareerLegend } from '../domain/career-legend-reference'

describe('career legend reference', () => {
  test('matches a legend whose id and name key agree', () => {
    expect(resolveCareerLegend(3, 'bodvar')).toEqual({
      legendId: 3,
      legendNameKey: 'bodvar',
      weaponOne: 'Hammer',
      weaponTwo: 'Sword',
    })
  })

  test('matches a legend whose name key differs from its display name', () => {
    expect(resolveCareerLegend(17, 'redraptor')).toMatchObject({ legendId: 17, legendNameKey: 'redraptor' })
    expect(resolveCareerLegend(17, 'red raptor')).toBeNull()
  })

  test.each([
    [4, 'cassidy', 'Blasters', 'Hammer'],
    [6, 'lord vraxx', 'Lance', 'Blasters'],
    [8, 'queen nai', 'Spear', 'Katars'],
  ])('names the weapons of legend %i (%s) the way players do', (legendId, legendNameKey, weaponOne, weaponTwo) => {
    expect(resolveCareerLegend(legendId, legendNameKey)).toEqual({ legendId, legendNameKey, weaponOne, weaponTwo })
  })

  test.each([
    ['an unknown id with a known name key', 9_999, 'bodvar'],
    ['a known id with an unknown name key', 3, 'brand new legend'],
    ['a known id with the name key of another legend', 3, 'cassidy'],
    ['an unknown id and name key', 9_999, 'brand new legend'],
    ['a name key in another case', 3, 'Bodvar'],
    ['the random pick, which has no weapons', 2, 'random'],
  ])('leaves %s unmatched', (_case, legendId, legendNameKey) => {
    expect(resolveCareerLegend(legendId, legendNameKey)).toBeNull()
  })
})

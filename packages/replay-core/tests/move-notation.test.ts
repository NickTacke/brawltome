import { expect, test } from 'bun:test'
import { moveNotation } from '../src/move-notation.ts'

test('moves read as players write them', () => {
  expect(moveNotation('SwordAirSideCombo')).toBe('sair')
  expect(moveNotation('SpearSmashDownComboActualGladiator')).toBe('dsig')
  expect(moveNotation('BaseNeutral')).toBe('nlight')
  expect(moveNotation('KatarAirUpHeavy')).toBe('rec')
  expect(moveNotation('ChargeThrow')).toBe('throw')
  expect(moveNotation('GreatswordSN2Ender')).toBe('nender')
  expect(moveNotation('GreatswordDStance')).toBe('')
  expect(moveNotation('')).toBe('')
  expect(moveNotation('AxeSmashUp')).toBe('nsig')
  expect(moveNotation('HammerGroundPound')).toBe('gp')
  expect(moveNotation('BowAirDown')).toBe('dair')
  expect(moveNotation('BaseSide')).toBe('slight')
  expect(moveNotation('BaseDown')).toBe('dlight')
  expect(moveNotation('SwordThrownHit')).toBe('throw')
  expect(moveNotation('BaseLight')).toBe('clash')
})

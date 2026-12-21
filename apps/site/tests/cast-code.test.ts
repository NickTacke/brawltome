import { describe, expect, test } from 'bun:test'
import { castCode, hitCode, insightCode } from '../src/components/match/page/replay/cast-code'

describe('a move as players write it', () => {
  test('is read from the name of its cast', () => {
    expect(castCode('SwordAirSideCombo')).toBe('sair')
    expect(castCode('AxeNeutral')).toBe('nlight')
    expect(castCode('GreatswordSNBridge')).toBe('nbridge')
    expect(castCode('DashCloud')).toBeNull()
  })

  test('is the same attack when it also joins or splits the chakrams', () => {
    expect(castCode('ChakramModeSwapSide')).toBe('slight')
    expect(castCode('ChakramModeSwapAirDown')).toBe('dair')
    expect(insightCode('ModeSwapAirDown')).toBe('dair')
  })

  test('is a clash when two hits met', () => {
    expect(hitCode('ClashHeavy')).toBe('clash')
  })

  test('comes from an insight as the insight has it', () => {
    expect(insightCode('Side air')).toBe('sair')
  })
})

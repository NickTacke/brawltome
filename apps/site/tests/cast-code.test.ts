import { describe, expect, test } from 'bun:test'
import { castCode, hitCode, insightCode } from '../src/components/match/page/replay/cast-code'

describe('a move as players write it', () => {
  test('is read from the name of its cast', () => {
    expect(castCode('SwordAirSideCombo')).toBe('sair')
    expect(castCode('AxeNeutral')).toBe('nlight')
    expect(castCode('SwordAirUpHeavy')).toBe('rec')
    expect(castCode('BaseSmashDown')).toBe('dsig')
    expect(castCode('GreatswordNN2Ender')).toBe('nender')
    expect(castCode('GreatswordSNBridge')).toBe('nbridge')
    expect(castCode('DashCloud')).toBeNull()
  })

  test('is the same attack when it also joins or splits the chakrams', () => {
    expect(castCode('ChakramModeSwapSide')).toBe('slight')
    expect(castCode('ChakramModeSwapAirDown')).toBe('dair')
    expect(insightCode('ModeSwapAirDown')).toBe('dair')
  })

  test('is a throw for a weapon in flight, which nobody pressed', () => {
    expect(hitCode('SwordThrown')).toBe('throw')
    expect(castCode('SwordThrown')).toBeNull()
  })

  test('is a clash when two hits met', () => {
    expect(hitCode('ClashHeavy')).toBe('clash')
  })

  test('keeps its own name when no rule knows it', () => {
    expect(hitCode('BaseDash')).toBe('basedash')
    expect(castCode('BaseDash')).toBeNull()
  })

  test('comes from an insight as the insight has it', () => {
    expect(insightCode('Side air')).toBe('sair')
  })
})

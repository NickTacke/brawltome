import { describe, expect, test } from 'bun:test'
import { castCode, hitCode, insightCode } from '../src/components/match/page/replay/cast-code'

describe('a move as players write it', () => {
  test('is read from the name of its cast', () => {
    expect(castCode('SwordAirSideCombo')).toBe('sAir')
    expect(castCode('AxeNeutral')).toBe('nLight')
    expect(castCode('SwordAirUpHeavy')).toBe('Rec')
    expect(castCode('BaseSmashDown')).toBe('dSig')
    expect(castCode('GreatswordNN2Ender')).toBe('nLight')
    expect(castCode('GreatswordSNBridge')).toBe('nLight')
    expect(castCode('DashCloud')).toBeNull()
  })

  test('is the same attack when it also joins or splits the chakrams', () => {
    expect(castCode('ChakramModeSwapSide')).toBe('sLight')
    expect(castCode('ChakramModeSwapAirDown')).toBe('dAir')
    expect(insightCode('ModeSwapAirDown', 'Chakram')).toBe('dAir')
  })

  test('is a throw for a weapon in flight, which nobody pressed', () => {
    expect(hitCode('SwordThrown', 'Sword')).toBe('Throw')
    expect(castCode('SwordThrown')).toBeNull()
  })

  test('goes by what a gadget is, which has no moves', () => {
    expect(hitCode('BombPassPower', 'StickyBomb')).toBe('Sticky Bomb')
    expect(insightCode('Thrown', 'ProxMine')).toBe('Mine')
    expect(insightCode('BotFlyby', 'SpawnBotFlyby')).toBe('Sidekick')
  })

  test('is a clash when two hits met', () => {
    expect(hitCode('ClashHeavy', 'Sword')).toBe('Clash')
  })

  test('keeps its own name when no rule knows it', () => {
    expect(hitCode('BaseDash', 'Sword')).toBe('basedash')
    expect(castCode('BaseDash')).toBeNull()
  })

  test('comes from an insight as the insight has it', () => {
    expect(insightCode('Side air', 'Chakram')).toBe('sAir')
  })
})

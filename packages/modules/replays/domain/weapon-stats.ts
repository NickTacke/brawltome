import type { ReplayDataContract } from '@brawltome/contracts'
import { weaponLabel } from '@brawltome/contracts/match-insights-rules'
import { isRealWeapon } from '@brawltome/match-insights'

type WeaponStats = ReplayDataContract['stats'][number]['weaponStats'][number]

type Block = Record<string, unknown>

// a player's dump holds a block per thing they held: TimeHeld, DamageTaken, and a block per move with what it did to
// opponents (EnemyDamage, EnemyKOs). only the game's own weapons go out, as in the data's `weapons`
export function weaponStatsOf(dump: unknown): WeaponStats[] {
  if (!isBlock(dump)) {
    return []
  }

  const rows = Object.entries(dump).flatMap(([weapon, block]) =>
    isRealWeapon(weapon) && isBlock(block) ? [rowOf(weapon, block)] : [],
  )

  return rows.sort((left, right) => right.timeHeldMs - left.timeHeldMs)
}

function rowOf(weapon: string, block: Block): WeaponStats {
  const moves = Object.values(block).filter(isBlock)

  return {
    weapon,
    displayName: weaponLabel(weapon),
    timeHeldMs: Math.round(numberOf(block.TimeHeld)),
    // the game keeps two decimals, which a sum of floats loses
    damageDealt: Math.round(sumOf(moves, 'EnemyDamage') * 100) / 100,
    damageTaken: numberOf(block.DamageTaken),
    kos: Math.round(sumOf(moves, 'EnemyKOs')),
  }
}

function sumOf(moves: Block[], counter: string): number {
  return moves.reduce((total, move) => total + numberOf(move[counter]), 0)
}

function numberOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function isBlock(value: unknown): value is Block {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

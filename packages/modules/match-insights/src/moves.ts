import type { MoveRow, WeaponRow } from '@brawltome/contracts'
import { weaponLabel } from '@brawltome/contracts/match-insights-rules'
import type { ThrowEvent } from './line'
import { counterKeyOf, counterLabel } from './move-names'
import type { PlayerStats } from './player-stats'
import type { Strike } from './strikes'
import { isRealWeapon } from './weapon-names'

// the game's counters per weapon and per move, as rows: weapons most held first, moves most damage first. the game
// counts a multi-hit move's every hit, so the uses that landed come from the player's own strikes instead

// a throw lands when it hits; any other use when the swing hit an enemy
function isLandedUse(strike: Strike, weapon: string, key: string): boolean {
  if (strike.weapon !== weapon || strike.hits.length === 0) {
    return false
  }

  if (key === 'Throw') {
    return strike.kind === 'throw'
  }

  return strike.kind === 'swing' && counterKeyOf(strike.move) === key
}

// it hits when it sticks, when it jumps over to somebody else and when it goes off
const stickyBomb = 'StickyBomb'

// a bomb goes off within 4 seconds of its throw, about 230 steps. a hit later than this was with somebody else's bomb
const longestFuseSteps = 300

function throwOf(throws: ThrowEvent[], { weapon, step }: Strike): ThrowEvent | undefined {
  return throws.findLast(
    (thrown) => thrown.weapon === weapon && thrown.step <= step && step - thrown.step <= longestFuseSteps,
  )
}

function landedUses(strikes: Strike[], throws: ThrowEvent[], weapon: string, key: string): number {
  const landed = strikes.filter((strike) => isLandedUse(strike, weapon, key))

  if (weapon !== stickyBomb) {
    return landed.length
  }

  // one that jumped over from somebody else was not this player's throw
  const throwsLanded = new Set(landed.flatMap((strike) => throwOf(throws, strike) ?? []))

  return throwsLanded.size
}

export function readMoveRows(stats: PlayerStats, strikes: Strike[], throws: ThrowEvent[]): MoveRow[] {
  const rows = stats.weapons.flatMap(({ weapon, moves }) =>
    moves.map(
      ([key, counters]): MoveRow => ({
        key: `${weapon}.${key}`,
        label: counterLabel(key),
        weapon,
        uses: counters.Uses,
        usesLanded: landedUses(strikes, throws, weapon, key),
        damage: counters.EnemyDamage,
        kos: counters.EnemyKOs,
        gravityCancels: counters.GCUses,
      }),
    ),
  )

  return rows.sort((left, right) => right.damage - left.damage)
}

export function readWeaponRows(stats: PlayerStats): WeaponRow[] {
  const rows = stats.weapons.map(
    ({ weapon, heldMs, moves }): WeaponRow => ({
      weapon,
      label: weaponLabel(weapon),
      isWeapon: isRealWeapon(weapon),
      heldMs,
      damage: moves.reduce((total, [, counters]) => total + counters.EnemyDamage, 0),
    }),
  )

  return rows.sort((left, right) => right.heldMs - left.heldMs)
}

// the ways a dodge can go, told from where the enemy it was about stood: in is towards them. the order is the graph's,
// with the enemy on the right
export const dodgeWays = ['up-out', 'up', 'up-in', 'out', 'spot', 'in', 'down-out', 'down', 'down-in'] as const

export type DodgeWay = (typeof dodgeWays)[number]

// two players with less than a body between them, sideways, stand on top of each other
export const bodyWidth = 80

type Rise = 'up' | 'down' | null
type Side = 'left' | 'right' | null

// the game names the direction, as up-left, and leaves it empty for a dodge on the spot
function partsOf(direction: string): { rise: Rise; side: Side } {
  const names = direction.split('-')
  const rise = names.includes('up') ? 'up' : null
  const side = names.includes('left') ? 'left' : null

  return {
    rise: names.includes('down') ? 'down' : rise,
    side: names.includes('right') ? 'right' : side,
  }
}

// a dodge to the side the enemy is on goes in. from on top of them it goes out to either side, as it can only take
// them away, and so does one made with no enemy in play
function turnOf(side: Exclude<Side, null>, ownX: number, enemyX: number | null): 'in' | 'out' {
  if (enemyX === null || Math.abs(enemyX - ownX) < bodyWidth) {
    return 'out'
  }

  const isEnemyLeft = enemyX < ownX

  return (side === 'left') === isEnemyLeft ? 'in' : 'out'
}

// the way a dodge went: its direction with left and right turned into in and out
export function wayOf(direction: string, ownX: number, enemyX: number | null): DodgeWay {
  const { rise, side } = partsOf(direction)

  if (!side) {
    return rise ?? 'spot'
  }

  const turn = turnOf(side, ownX, enemyX)

  return rise ? `${rise}-${turn}` : turn
}

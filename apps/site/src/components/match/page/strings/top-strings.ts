import type { StoryHit } from '../match-story'
import type { LandedString } from './landed-strings'

// the same moves in the same order, with every time they landed
export type TopString = {
  key: string
  hits: StoryHit[]
  // on average
  damage: number
  times: LandedString[]
}

function keyOf({ hits }: LandedString): string {
  return hits.map(({ weapon, code }) => `${weapon}.${code}`).join('>')
}

function totalOf({ times }: TopString): number {
  return times.reduce((total, { damage }) => total + damage, 0)
}

function groupByMoves(strings: LandedString[]): TopString[] {
  const byMoves = Map.groupBy(strings, keyOf)

  return [...byMoves].map(([key, times]) => {
    const damage = times.reduce((total, string) => total + string.damage, 0) / times.length

    return { key, hits: times[0]?.hits ?? [], damage, times }
  })
}

// a player's best few: the one that did the most damage and the ones that did the most over the match, the hardest
// first
export function topStringsOf(strings: LandedString[], most: number): TopString[] {
  const [hardest] = strings.toSorted((left, right) => right.damage - left.damage)

  if (!hardest) {
    return []
  }

  const groups = groupByMoves(strings)
  const first = groups.filter(({ times }) => times.includes(hardest))
  const others = groups.filter((group) => !first.includes(group))
  const kept = others.toSorted((left, right) => totalOf(right) - totalOf(left)).slice(0, most - 1)

  return [...first, ...kept.toSorted((left, right) => right.damage - left.damage)]
}

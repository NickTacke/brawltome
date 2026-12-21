import type { FollowUpNode } from './follow-up-node'
import type { StringRun } from './string-run'

// a string as a player writes it, with how often every move of it landed and what it did on average
export type TopString = {
  key: string
  weapon: string
  codes: string[]
  count: number
  damage: number
  kos: number
  // each time it happened
  runs: StringRun[]
}

function stringsUnder(node: FollowUpNode, before: FollowUpNode[]): TopString[] {
  if (node.landed === 0) {
    return []
  }

  const path = [...before, node]
  const deeper = node.children.flatMap((child) => stringsUnder(child, path))

  // one move alone is a hit, not a string
  if (path.length < 2) {
    return deeper
  }

  const string = {
    key: path.map((move) => move.key).join('>'),
    weapon: path[0]?.weapon ?? node.weapon,
    codes: path.map((move) => move.code),
    count: node.landed,
    damage: node.stringDamage / node.landed,
    kos: node.kos,
    runs: node.runs,
  }

  return [string, ...deeper]
}

function stringsOf(starters: FollowUpNode[]): TopString[] {
  return starters.flatMap((starter) => stringsUnder(starter, []))
}

type TopStrings = { mostUsed: TopString | null; mostDamage: TopString | null }

// the string landed most often, when one landed more than once, and the one that did the most damage. a longer
// string holds its shorter ones, so of two with the same count the longer says more
export function topStringsOf(starters: FollowUpNode[]): TopStrings {
  const strings = stringsOf(starters)

  const byCount = [...strings].sort(
    (left, right) => right.count - left.count || right.codes.length - left.codes.length || right.damage - left.damage,
  )

  const mostUsed = byCount[0] && byCount[0].count > 1 ? byCount[0] : null

  const byDamage = strings
    .filter((string) => string.key !== mostUsed?.key)
    .sort((left, right) => right.damage - left.damage || right.codes.length - left.codes.length)

  return { mostUsed, mostDamage: byDamage[0] ?? null }
}

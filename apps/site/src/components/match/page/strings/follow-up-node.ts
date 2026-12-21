import type { StringRun } from './string-run'

// one move at one place in a player's strings: every time they pressed it there. a starter's tries are its swings in
// neutral; a follow-up's are the times it was pressed after the move above it landed
export type FollowUpNode = {
  key: string
  // the game's name for the weapon held, such as `RocketLance`
  weapon: string
  // the move as players write it, such as `nlight`
  code: string
  tries: number
  landed: number
  // landed while the target was still stunned from the hit before; always 0 for a starter
  trueLinks: number
  // the damage of this move and everything that followed it, over all its tries
  damageFrom: number
  // the whole damage of every string this move landed in, from its starter to its last hit
  stringDamage: number
  // strings through here that ended in a KO
  kos: number
  // the strings through here, in the order they happened
  runs: StringRun[]
  children: FollowUpNode[]
}

export function emptyNode(weapon: string, code: string): FollowUpNode {
  return {
    key: `${weapon}.${code}`,
    weapon,
    code,
    tries: 0,
    landed: 0,
    trueLinks: 0,
    damageFrom: 0,
    stringDamage: 0,
    kos: 0,
    runs: [],
    children: [],
  }
}

export function childOf(parent: FollowUpNode, weapon: string, code: string): FollowUpNode {
  const key = `${weapon}.${code}`
  const existing = parent.children.find((child) => child.key === key)

  if (existing) {
    return existing
  }

  const child = emptyNode(weapon, code)

  parent.children.push(child)

  return child
}

// most pressed first, then most damage
export function sortChildren(node: FollowUpNode): void {
  node.children.sort((left, right) => right.tries - left.tries || right.damageFrom - left.damageFrom)

  for (const child of node.children) {
    sortChildren(child)
  }
}

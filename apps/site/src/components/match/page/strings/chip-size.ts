import { formatDamage } from '../../match-format'
import type { FollowUpNode } from './follow-up-node'
import type { MeasureLabel, StrandSizes } from './strand-layout'

// how the strings are laid out on this page: every move a chip, every string through it a ribbon

export const treeSizes: StrandSizes = {
  runWidth: 22,
  curveWidth: 52,
  endWidth: 44,
  tailWidth: 84,
  rowHeight: 36,
  pitch: 7,
}

// for a place the tree doesn't fit in, such as a phone
export const tightTreeSizes: StrandSizes = { ...treeSizes, runWidth: 9, curveWidth: 24, endWidth: 32 }

export const chipHeight = 28

// golos text at 15 px semibold and 14 px, a little wide so no name touches its ribbons
const nameLetterPx = 8.8
const smallLetterPx = 8.2
const chipPaddingPx = 8
const iconPx = 22
const gapPx = 8

export function countOf(node: FollowUpNode, depth: number): string | null {
  // one try at a follow-up is one ribbon, landed or not
  return depth === 0 || node.tries > 1 ? `${node.landed}/${node.tries}` : null
}

// what the whole string did on average, for a move that landed
export function averageOf(node: FollowUpNode): string | null {
  return node.landed > 0 ? formatDamage(node.stringDamage / node.landed) : null
}

export function chipWidthOf(node: FollowUpNode, hasWeaponIcon: boolean): number {
  return Math.ceil(node.code.length * nameLetterPx + chipPaddingPx * 2 + (hasWeaponIcon ? iconPx : 0))
}

export const measureChip: MeasureLabel = (node, depth, hasWeaponIcon) => {
  const beside = [averageOf(node), countOf(node, depth)].filter((text) => text !== null)
  const besideWidth = beside.reduce((total, text) => total + gapPx + text.length * smallLetterPx, 0)

  return Math.ceil(chipWidthOf(node, hasWeaponIcon) + besideWidth + gapPx * 1.5)
}

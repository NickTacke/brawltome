// what a player whose skin or weapon skin isn't the same on both sides shows (ManifestSides): their group's bones are
// named by view, and a draw takes the bone in its own view where the group has a row for it

import { sideName } from './format.ts'

// SideIds are the ids of a pack's names as seen while the player faces one way, -1 for a name without a row: those of
// a draw whose matrix leaves its bone as it is, and those of one whose matrix mirrors it
export type SideIds = { plain: Int32Array; mirrored: Int32Array }

export type PackSides = { right: SideIds; left: SideIds }

// packSidesOf is undefined when no name has a side of its own, as for most players
export function packSidesOf(names: string[], idOf: (name: string) => number): PackSides | undefined {
  const idsIn = (facingRight: boolean, isMirrored: boolean) =>
    Int32Array.from(names, (name) => idOf(sideName(name, { facingRight, isMirrored })))

  const right = { plain: idsIn(true, false), mirrored: idsIn(true, true) }
  const left = { plain: idsIn(false, false), mirrored: idsIn(false, true) }
  const hasSides = [right.plain, right.mirrored, left.plain, left.mirrored].some((ids) => ids.some((id) => id >= 0))

  return hasSides ? { right, left } : undefined
}

// sideIdAt is the id a draw's bone has in its own view, the draw at an offset into a frame's (DRAW_FIELDS)
export function sideIdAt(sides: SideIds, draws: Float32Array, offset: number): number {
  const determinant = draws[offset + 3] * draws[offset + 6] - draws[offset + 4] * draws[offset + 5]
  const ids = determinant < 0 ? sides.mirrored : sides.plain

  return ids[draws[offset]] ?? -1
}

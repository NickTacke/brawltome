import type { FollowUpNode } from './follow-up-node'

// one starter's tree drawn as strands: every string that began with it is one line running left to right through
// the moves it went through. a move's name stands where its strands pass, and each try at it is one strand

export type StrandSizes = {
  // the least a strand runs on after a move's name, and the bend to the next name
  runWidth: number
  curveWidth: number
  // room after the last run for a KO, and under a move's follow-ups for the strings that went no further
  endWidth: number
  tailWidth: number
  rowHeight: number
  pitch: number
}

// how wide a move's name, count and damage are drawn; a starter (depth 0) and a move on another weapon show more
export type MeasureLabel = (node: FollowUpNode, depth: number, hasWeaponIcon: boolean) => number

// a link drawn whole was true, the target had no way out; a broken one landed but could have been dodged; a missed
// one whiffed
export type StrandKind = 'whole' | 'broken' | 'missed'

export type Strand = { path: string; kind: StrandKind }

export type PlacedMove = {
  node: FollowUpNode
  // the string up to this move, starter first
  codes: string[]
  depth: number
  x: number
  y: number
  width: number
  hasWeaponIcon: boolean
}

// where strings stopped: after a last move that took a stock, or under the follow-ups of a move some strings went
// no further than, with how many of those went back to neutral
export type PlacedEnd = { x: number; y: number; kos: number; resets: number | null }

export type StrandLayout = {
  width: number
  height: number
  moves: PlacedMove[]
  strands: Strand[]
  ends: PlacedEnd[]
}

type Drawing = StrandLayout & { sizes: StrandSizes; measure: MeasureLabel; columnXs: number[]; columnWidths: number[] }

type Above = { node: FollowUpNode; codes: string[] }

// a move that has its place, and where the strings that went on from it leave its row
type Leaving = Above & { depth: number; top: number; fromX: number; fromYs: number[] }

// a bend stops this far before the name it runs to
const nameGap = 5

function triedAfter(node: FollowUpNode): number {
  return node.children.reduce((sum, child) => sum + child.tries, 0)
}

// a starter's misses in neutral began no string, so only its landed tries are strands
function strandCount(node: FollowUpNode, depth: number): number {
  return depth === 0 ? node.landed : node.tries
}

function hasTail(node: FollowUpNode): boolean {
  return node.children.length > 0 && node.landed > triedAfter(node)
}

function heightOf(node: FollowUpNode, depth: number, sizes: StrandSizes): number {
  const below = node.children.reduce((sum, child) => sum + heightOf(child, depth + 1, sizes), 0)
  const tail = hasTail(node) ? sizes.rowHeight : 0
  const bundle = strandCount(node, depth) * sizes.pitch + sizes.pitch

  return Math.max(sizes.rowHeight, bundle, below + tail)
}

function hasOwnIcon(node: FollowUpNode, above: FollowUpNode | null): boolean {
  return above === null || above.weapon !== node.weapon
}

// a column is as wide as the widest name in it
function widenColumns(drawing: Drawing, node: FollowUpNode, above: FollowUpNode | null, depth: number) {
  const width = drawing.measure(node, depth, hasOwnIcon(node, above))

  drawing.columnWidths[depth] = Math.max(drawing.columnWidths[depth] ?? 0, width)

  for (const child of node.children) {
    widenColumns(drawing, child, node, depth + 1)
  }
}

function columnX(drawing: Drawing, depth: number): number {
  const known = drawing.columnXs[depth]

  if (known !== undefined) {
    return known
  }

  const { runWidth, curveWidth } = drawing.sizes

  const x =
    depth === 0 ? 0 : columnX(drawing, depth - 1) + (drawing.columnWidths[depth - 1] ?? 0) + runWidth + curveWidth

  drawing.columnXs[depth] = x

  return x
}

function bundleYs(y: number, count: number, pitch: number): number[] {
  return Array.from({ length: count }, (_, index) => y + (index - (count - 1) / 2) * pitch)
}

function bend(fromX: number, fromY: number, toX: number, toY: number): string {
  const middleX = (fromX + toX) / 2

  return `M${fromX} ${fromY}C${middleX} ${fromY} ${middleX} ${toY} ${toX} ${toY}`
}

// a line goes on after a move's name only when the move landed
function drawRun(drawing: Drawing, node: FollowUpNode, runStart: number, runEnd: number, ys: number[]) {
  for (const y of ys.slice(0, node.landed)) {
    drawing.strands.push({ path: `M${runStart} ${y}H${runEnd}`, kind: 'whole' })
  }
}

function linkKind(child: FollowUpNode, index: number): StrandKind {
  if (index < child.trueLinks) {
    return 'whole'
  }

  return index < child.landed ? 'broken' : 'missed'
}

// the strings that went no further bend down under the follow-ups and stop
function drawTail(drawing: Drawing, { node, fromX, fromYs }: Leaving, toX: number, y: number) {
  const ys = bundleYs(y, fromYs.length, drawing.sizes.pitch)

  for (const [index, fromY] of fromYs.entries()) {
    drawing.strands.push({ path: bend(fromX, fromY, toX - nameGap, ys[index] ?? y), kind: 'whole' })
  }

  const kosBelow = node.children.reduce((sum, child) => sum + child.kos, 0)
  const kos = node.kos - kosBelow

  drawing.ends.push({ x: toX, y, kos, resets: fromYs.length - kos })
}

function placeChildren(drawing: Drawing, leaving: Leaving) {
  const { node, codes, depth, top, fromX, fromYs } = leaving
  const { sizes } = drawing
  const childX = columnX(drawing, depth + 1)
  const below = node.children.reduce((sum, child) => sum + heightOf(child, depth + 1, sizes), 0)
  const tail = hasTail(node) ? sizes.rowHeight : 0
  // a move with more strands than its follow-ups need rows keeps them in its middle
  let childTop = top + (heightOf(node, depth, sizes) - below - tail) / 2
  let taken = 0

  for (const child of node.children) {
    const childYs = placeMove(drawing, child, { node, codes }, depth + 1, childTop)

    for (const [index, childY] of childYs.entries()) {
      const path = bend(fromX, fromYs[taken + index] ?? childY, childX - nameGap, childY)

      drawing.strands.push({ path, kind: linkKind(child, index) })
    }

    taken += child.tries
    childTop += heightOf(child, depth + 1, sizes)
  }

  if (hasTail(node)) {
    const stopped = { ...leaving, fromYs: fromYs.slice(taken, node.landed) }

    drawTail(drawing, stopped, childX, childTop + sizes.rowHeight / 2)
  }
}

// places a move with everything under it and returns where its strands run
function placeMove(drawing: Drawing, node: FollowUpNode, above: Above | null, depth: number, top: number): number[] {
  const { sizes } = drawing
  const x = columnX(drawing, depth)
  const y = top + heightOf(node, depth, sizes) / 2
  const hasWeaponIcon = hasOwnIcon(node, above?.node ?? null)
  const width = drawing.measure(node, depth, hasWeaponIcon)
  const runEnd = x + (drawing.columnWidths[depth] ?? width) + sizes.runWidth
  const ys = bundleYs(y, strandCount(node, depth), sizes.pitch)
  const codes = [...(above?.codes ?? []), node.code]

  drawing.moves.push({ node, codes, depth, x, y, width, hasWeaponIcon })
  drawRun(drawing, node, x + width, runEnd, ys)
  drawing.width = Math.max(drawing.width, runEnd + sizes.endWidth)

  if (node.children.length === 0 && node.kos > 0) {
    drawing.ends.push({ x: runEnd, y, kos: node.kos, resets: null })
  }

  placeChildren(drawing, { node, codes, depth, top, fromX: runEnd, fromYs: ys })

  return ys
}

export function layoutStrands(starter: FollowUpNode, sizes: StrandSizes, measure: MeasureLabel): StrandLayout {
  const drawing: Drawing = {
    sizes,
    measure,
    columnXs: [],
    columnWidths: [],
    width: 0,
    height: heightOf(starter, 0, sizes),
    moves: [],
    strands: [],
    ends: [],
  }

  widenColumns(drawing, starter, null, 0)
  placeMove(drawing, starter, null, 0, 0)

  const { width, height, moves, strands, ends } = drawing
  const tails = ends.filter((end) => end.resets !== null)
  const tailsEnd = Math.max(0, ...tails.map((end) => end.x + sizes.tailWidth))

  return { width: Math.max(width, tailsEnd), height, moves, strands, ends }
}

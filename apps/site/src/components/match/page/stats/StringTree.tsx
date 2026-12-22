import { useState } from 'react'
import { slotColour } from '../../match-styles'
import { weaponImageUrl } from '../../modules/weapon-image'
import { weaponLabel } from '../../weapon-label'
import type { Clip } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import {
  averageOf,
  chipHeight,
  chipWidthOf,
  countOf,
  measureChip,
  tightTreeSizes,
  treeSizes,
} from '../strings/chip-size'
import type { FollowUpNode } from '../strings/follow-up-node'
import type { PlacedEnd, PlacedMove, Strand, StrandLayout } from '../strings/strand-layout'
import { layoutStrands } from '../strings/strand-layout'
import type { StringRun } from '../strings/string-run'
import { useBoxWidth } from '../strings/use-box-width'
import { markPress, markStyle } from './mark-look'

export function ribbonColour(kind: Strand['kind'], slot: number): string {
  if (kind === 'missed') {
    return 'rgb(255 255 255 / 0.2)'
  }

  return kind === 'whole' ? slotColour(slot) : `color-mix(in oklab, ${slotColour(slot)} 38%, var(--color-ink))`
}

export function ribbonWidthOf(kind: Strand['kind']): number {
  return kind === 'missed' ? 2 : 5
}

function spokenMove({ node, codes }: PlacedMove): string {
  const links = node.trueLinks > 0 ? `, ${node.trueLinks} true` : ''

  return `${codes.join(' then ')}: landed ${node.landed} of ${node.tries}${links}`
}

type MoveProps = { move: PlacedMove; slot: number; clips: Clip[] }

function Move({ move, slot, clips }: MoveProps) {
  const mark = useClipMarks()
  const { node, depth, x, y, width, hasWeaponIcon } = move
  const hasLanded = node.landed > 0

  return (
    <button
      type="button"
      aria-label={spokenMove(move)}
      disabled={clips.length === 0}
      className={`absolute flex items-center gap-2 text-[14px] leading-none whitespace-nowrap tabular-nums ${clips.length > 0 ? markPress : ''}`}
      style={{ left: x, top: y - chipHeight / 2, width, height: chipHeight }}
      {...mark(clips)}
    >
      <span
        className={`flex h-full items-center gap-1.5 px-2 text-[15px] font-semibold ${hasLanded ? 'text-strong' : 'text-soft'}`}
        style={{ width: chipWidthOf(node, hasWeaponIcon), ...markStyle(slot, hasLanded ? 'hit' : 'miss') }}
      >
        {hasWeaponIcon ? (
          <img src={weaponImageUrl(node.weapon)} alt={weaponLabel(node.weapon)} className="size-4 object-contain" />
        ) : null}
        {node.code}
      </span>
      {hasLanded ? <span className="font-bold text-strong">{averageOf(node)}</span> : null}
      <span className="text-soft">{countOf(node, depth)}</span>
    </button>
  )
}

// a string that took the stock, or how many went back to neutral
function End({ end }: { end: PlacedEnd }) {
  return (
    <span
      className="absolute flex items-center gap-1.5 pl-1.5 text-[13px] leading-none whitespace-nowrap text-soft tabular-nums"
      style={{ left: end.x, top: end.y - chipHeight / 2, height: chipHeight }}
    >
      {end.resets ? <span>reset{end.resets > 1 ? ` ×${end.resets}` : ''}</span> : null}
      {end.kos > 0 ? <span className="font-bold text-strong">{end.kos > 1 ? `${end.kos} KOs` : 'KO'}</span> : null}
    </span>
  )
}

// a tree wider than its place is drawn smaller, down to this; past it the tree is drawn tighter, and then the place
// scrolls
const smallestScale = 0.85

// a thick bundle of ribbons or a focus ring reaches this far past its row, in px; as the padding round the tree
const bleed = 6
// a tree wider than this gets two columns
const wideTree = 600

export function isWideTree(starter: FollowUpNode): boolean {
  return layoutStrands(starter, treeSizes, measureChip).width > wideTree
}

function layoutFor(starter: FollowUpNode, boxWidth: number): StrandLayout {
  const roomy = layoutStrands(starter, treeSizes, measureChip)
  const fits = boxWidth === 0 || roomy.width * smallestScale <= boxWidth

  return fits ? roomy : layoutStrands(starter, tightTreeSizes, measureChip)
}

type StringTreeProps = { starter: FollowUpNode; slot: number; clipsOf: (runs: StringRun[]) => Clip[] }

// everything that followed one starter: each string is a ribbon through the moves it went through
export function StringTree({ starter, slot, clipsOf }: StringTreeProps) {
  const [box, setBox] = useState<HTMLDivElement | null>(null)
  const boxWidth = useBoxWidth(box)
  const { width, height, strands, moves, ends } = layoutFor(starter, boxWidth)
  const scale = boxWidth > 0 ? Math.min(1, Math.max(smallestScale, boxWidth / width)) : 1

  return (
    <div
      ref={setBox}
      className="-mx-[6px] overflow-x-auto overflow-y-hidden p-[6px] [scrollbar-width:none]"
      style={{ height: height * scale + bleed * 2 }}
    >
      <div className="relative origin-top-left" style={{ width, height, transform: `scale(${scale})` }}>
        <svg aria-hidden="true" className="absolute inset-0 overflow-visible" width={width} height={height} fill="none">
          {strands.map(({ path, kind }) => (
            <path key={path} d={path} stroke={ribbonColour(kind, slot)} strokeWidth={ribbonWidthOf(kind)} />
          ))}
        </svg>
        {moves.map((move) => (
          <Move key={`${move.x}-${move.y}`} move={move} slot={slot} clips={clipsOf(move.node.runs)} />
        ))}
        {ends.map((end) => (
          <End key={`${end.x}-${end.y}`} end={end} />
        ))}
      </div>
    </div>
  )
}

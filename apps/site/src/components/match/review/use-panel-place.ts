import type { RefObject } from 'react'
import { useLayoutEffect, useState } from 'react'
import type { Pose } from '../stage/pose'
import { useStageBox } from '../stage/use-stage-box'

// the panel's bottom-2, as its band runs from the stage's edge
const panelGapPx = 8
// the players' sizes below were measured on a stage this wide, a narrower stage shrinks them
const measuredStageWidthPx = 780
// above the feet the body with its tag, below them the ring of a review's stop
const bodyAbovePx = 72
const bodyBelowPx = 20

type Edge = 'top' | 'bottom'
type Size = { width: number; height: number }
type Placed = { key: string; edge: Edge }

export type PanelStudy = {
  // the frame the replay stands on, a stop or a pause; null while it plays
  key: string | null
  players: Pose[]
  // fullscreen takes the top; on a phone the bottom keeps the timeline's readout over the lanes, clear of the finger
  isBottomOnly: boolean
}

function isOnPlayers(edge: Edge, poses: Pose[], stage: Size, bandPx: number): boolean {
  const scale = Math.min(1, stage.width / measuredStageWidthPx)

  return poses.some((pose) => {
    const feet = pose.y * stage.height
    const top = feet - bodyAbovePx * scale
    const bottom = feet + bodyBelowPx * scale

    return edge === 'top' ? top < bandPx : bottom > stage.height - bandPx
  })
}

type EdgeChoice = { study: PanelStudy; stage: Size; bandPx: number; heldEdge: Edge | null; isHeld: boolean }

export function edgeFor({ study, stage, bandPx, heldEdge, isHeld }: EdgeChoice): Edge {
  if (study.isBottomOnly) {
    return 'bottom'
  }

  const taken = {
    top: isOnPlayers('top', study.players, stage, bandPx),
    bottom: isOnPlayers('bottom', study.players, stage, bandPx),
  }

  if (!isHeld) {
    return taken.bottom && !taken.top ? 'top' : 'bottom'
  }

  const kept = heldEdge ?? 'bottom'
  const other = kept === 'top' ? 'bottom' : 'top'

  return taken[kept] && !taken[other] ? other : kept
}

// decided once per frame so the lanes don't jump about under a scrub
export function usePanelPlace(panelRef: RefObject<HTMLElement | null>, study: PanelStudy, isHeld: boolean) {
  const [placed, setPlaced] = useState<Placed | null>(null)
  const box = useStageBox(panelRef, `${study.key}`)
  const bandPx = box ? box.element.height + panelGapPx : 0

  if (study.key === null && !isHeld && placed !== null) {
    setPlaced(null)
  }

  // skipped while the bottom is the only edge, so unfolding the lanes or leaving fullscreen at a stop decides it. the
  // band is read here, as it may have just grown from a thin bar back to the lanes before the box heard of it
  useLayoutEffect(() => {
    if (study.key === null || study.isBottomOnly || !box || placed?.key === study.key) {
      return
    }

    const bandNowPx = (panelRef.current?.offsetHeight ?? 0) + panelGapPx
    const edge = edgeFor({ study, stage: box.stage, bandPx: bandNowPx, heldEdge: placed?.edge ?? null, isHeld })

    setPlaced({ key: study.key, edge })
  }, [study, box, placed, isHeld, panelRef])

  const edge: Edge = study.isBottomOnly ? 'bottom' : (placed?.edge ?? 'bottom')

  return { edge, bandPx }
}

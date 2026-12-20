import { Maximize, Minimize } from 'lucide-react'
import type { ReactNode, RefObject } from 'react'
import { useRef } from 'react'
import { FoldButton } from './ReviewControls'
import { LanesPanel, onStage, shownOnStage, stageControlsGroup, TransportCorner, underStage } from './StageControls'
import { useFoldFocus } from './use-fold-focus'
import type { Fullscreen } from './use-fullscreen'
import type { LanesFold } from './use-lanes-fold'
import type { StageControlsState } from './use-stage-controls'

const fullscreenPlace = 'absolute top-2 right-2 flex size-8 phone:col-start-3 phone:row-start-1 phone:size-11'

function FullscreenButton({ fullscreen, controls }: { fullscreen: Fullscreen; controls: StageControlsState }) {
  const Icon = fullscreen.isOn ? Minimize : Maximize
  const label = fullscreen.isOn ? 'Leave fullscreen' : 'Fullscreen'

  return (
    <button
      type="button"
      aria-label={label}
      title={`${label} (F)`}
      onClick={fullscreen.toggle}
      {...controls.bar}
      className={`${fullscreenPlace} cursor-pointer items-center justify-center text-soft hover:text-strong ${onStage} ${shownOnStage(controls.isShown)} ${underStage}`}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  )
}

export type LanesPlace = {
  edge: 'top' | 'bottom'
  // measured to keep a card beside the lanes
  panelRef?: RefObject<HTMLDivElement | null>
  onHeld?: (isHeld: boolean) => void
}

type StageDeckProps = {
  controls: StageControlsState
  fullscreen: Fullscreen
  lanes: LanesPlace
  fold: LanesFold
  transport: ReactNode
  // the readout opens away from the stage's edge
  timeline: (opensBelow: boolean) => ReactNode
  speed: ReactNode
  // shown on the stage only in fullscreen
  tools: ReactNode
  note: ReactNode
  // measured so a card on the stage keeps clear of the corner
  topLeftRef?: RefObject<HTMLDivElement | null>
  card?: ReactNode
}

type TopLeftProps = Pick<StageDeckProps, 'controls' | 'fullscreen' | 'tools' | 'note' | 'topLeftRef'>

// in fullscreen an upright phone's stage is too small to lie on, so the corner stands over it
const overStage = 'phone:top-auto phone:bottom-full phone:pb-2'

function TopLeftCorner({ controls, fullscreen, tools, note, topLeftRef }: TopLeftProps) {
  const place = fullscreen.isOn ? overStage : ''
  const toolsLook = `${onStage} ${shownOnStage(controls.isShown)} ${underStage}`

  return (
    <div
      ref={topLeftRef}
      data-stage-top-left
      className={`absolute top-2 left-2 flex flex-col items-start gap-1 ${place}`}
    >
      {fullscreen.isOn ? (
        <div {...controls.bar} className={`px-2 py-1 ${toolsLook}`}>
          {tools}
        </div>
      ) : null}
      {note}
    </div>
  )
}

export function StageDeck(props: StageDeckProps) {
  const { controls, fullscreen, lanes, fold } = props
  const isAlongTop = lanes.edge === 'top' && !fold.isFolded
  const groupRef = useRef<HTMLDivElement>(null)
  const foldButtonRef = useRef<HTMLButtonElement>(null)

  useFoldFocus(groupRef, foldButtonRef, fold.isFolded)

  const ends = (
    <>
      {props.speed}
      <FoldButton fold={fold} isAlongTop={isAlongTop} buttonRef={foldButtonRef} />
    </>
  )

  return (
    <>
      <div ref={groupRef} data-stage-controls-group className={stageControlsGroup}>
        <TopLeftCorner
          controls={controls}
          fullscreen={fullscreen}
          tools={props.tools}
          note={props.note}
          topLeftRef={props.topLeftRef}
        />
        <FullscreenButton fullscreen={fullscreen} controls={controls} />
        <TransportCorner
          isShown={controls.isShown}
          isPartOfBar={!isAlongTop}
          isFolded={fold.isFolded}
          bar={controls.bar}
        >
          {props.transport}
        </TransportCorner>
        <LanesPanel
          panelRef={lanes.panelRef}
          isShown={controls.isShown}
          edge={lanes.edge}
          isFolded={fold.isFolded}
          bar={controls.bar}
          onHeld={lanes.onHeld}
          timeline={props.timeline(isAlongTop)}
          ends={ends}
        />
      </div>
      {props.card}
    </>
  )
}

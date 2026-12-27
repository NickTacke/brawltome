import type { SummaryPlayer } from '@brawltome/contracts'
import type { RefObject } from 'react'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import type { TimeStore } from '../../viewer/time-store'
import { useFocusRelease } from '../moments/use-focus-release'
import type { PanelStep } from '../review/ReviewPanel'
import { StageCall } from './StageCall'
import { StageTitle } from './StageTitle'
import { Key, keyRow } from './StepKeys'
import type { StepRun } from './step-run'
import { useFullscreenStage } from './use-fullscreen-stage'

export type StepStart = { said: string; advance: PanelStep }

// in the picture's top left, across from the game's own corner and laid out as that is: one em is a face there, with the
// same room to the edges
const corner = '@container pointer-events-none absolute inset-x-0 top-0 aspect-video'
// a narrow page has it at its foot, which fullscreen hides
const onPage = 'z-10 max-lg:hidden sideways:block'

// goes with the viewer's own controls while the match plays, as nothing of a review is watched yet. like them it takes
// nothing from the tap that brings it back
const goesWhenIdle =
  'transition-opacity duration-[180ms] motion-reduce:transition-none in-data-[idle=true]:opacity-0 in-data-[idle=true]:*:pointer-events-none in-data-[waking=true]:*:pointer-events-none'

function StartCall({ said, advance }: StepStart) {
  return (
    <div className={goesWhenIdle}>
      <StageTitle>{said}</StageTitle>
      <span className={`pointer-events-auto mt-[0.6em] w-max text-[max(0.875rem,0.33em)] ${keyRow}`}>
        <Key keyName={advance.keyName} isLit isWide onPress={advance.go}>
          {advance.label}
        </Key>
      </span>
    </div>
  )
}

type CornerProps = {
  // null while no moment is watched
  run: StepRun | null
  start: StepStart | null
  players: SummaryPlayer[]
  time: TimeStore
  isOnTheWay: boolean
  isHalted: boolean
  isFullscreen: boolean
  onPlay: () => void
}

function Corner({ run, start, isFullscreen, ...playing }: CornerProps) {
  const cornerRef = useRef<HTMLDivElement>(null)

  useFocusRelease(cornerRef)

  return (
    <div ref={cornerRef} className={`${corner} ${isFullscreen ? '' : onPage}`}>
      <div className="absolute top-[0.2em] left-[0.4em] flex flex-col items-start text-[max(1.5rem,3.67cqw)]">
        {run ? <StageCall run={run} isFullscreen={isFullscreen} {...playing} /> : null}
        {!run && start ? <StartCall {...start} /> : null}
      </div>
    </div>
  )
}

// start is the review, where it can be started or gone on with
type StageStepsProps = Omit<CornerProps, 'isFullscreen'> & { stageRef: RefObject<HTMLElement | null> }

// steps the replay through a set of moments from the picture itself. fullscreen shows only what is inside the viewer, so
// there it moves in, and has the review's start too, which stands beside the replay on the page
export function StageSteps({ stageRef, start, ...props }: StageStepsProps) {
  const fullscreenStage = useFullscreenStage(stageRef)

  if (!fullscreenStage) {
    return props.run ? <Corner {...props} start={null} isFullscreen={false} /> : null
  }

  return props.run || start ? createPortal(<Corner {...props} start={start} isFullscreen />, fullscreenStage) : null
}

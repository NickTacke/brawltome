import type { CameraMode, OverlayFrame, Overlays } from '@brawltome/replay-viewer'
import { DEFAULT_OVERLAYS } from '@brawltome/replay-viewer'
import { useCallback, useRef, useState } from 'react'
import { CodePanel } from './CodePanel'
import type { CoreCall, ReadMatch } from './calls'
import { calls, readMatch } from './calls'
import { formatValue } from './format-value'
import { firstStep } from './settings'
import { useViewerOnDemand, ViewerStage } from './ViewerStage'

// each call's answer before the match has loaded, at the step it is shown at then
export type FirstAnswers = Record<string, string>

type Shown = { match: ReadMatch; step: number }

export const firstStepOf = (call: CoreCall): number => call.step ?? firstStep

function overlaysFor(call: CoreCall): Overlays {
  return call.overlay ? { ...DEFAULT_OVERLAYS, [call.overlay]: true } : DEFAULT_OVERLAYS
}

// the step on screen and the match it is in, for the calls to read, and the call's own drawing over it
function useShownStep(call: CoreCall) {
  const [shown, setShown] = useState<Shown>()
  const read = useRef<ReadMatch | undefined>(undefined)

  const drawOverlay = useCallback(
    (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => {
      const { timeline } = frame.match

      if (read.current?.timeline !== timeline) {
        read.current = readMatch(timeline)
      }

      const match = read.current
      const step = Math.floor(frame.step)

      call.draw?.(ctx, match, frame.step, frame.scale)
      setShown((current) => (current?.match === match && current.step === step ? current : { match, step }))
    },
    [call],
  )

  return { shown, drawOverlay }
}

type CallPickerProps = { picked: CoreCall; onPick: (call: CoreCall) => void }

function CallPicker({ picked, onPick }: CallPickerProps) {
  return (
    <div className="player-controls">
      <div>
        <div className="player-label" id="player-calls">
          What a call answers at this step
        </div>
        <div className="player-overlays" role="group" aria-labelledby="player-calls">
          {calls.map((call) => (
            <button key={call.name} type="button" aria-pressed={call === picked} onClick={() => onPick(call)}>
              {call.name}
            </button>
          ))}
        </div>
        <p className="player-note">{picked.note}</p>
      </div>
    </div>
  )
}

function answerCode(call: CoreCall, shown: Shown | undefined, firstAnswers: FirstAnswers): string {
  if (!shown) {
    return `${call.code(firstStepOf(call))}\n\n${firstAnswers[call.name]}`
  }

  return `${call.code(shown.step)}\n\n${formatValue(call.answer(shown.match, shown.step))}`
}

// replay-core's page: the match in the viewer, and what one of the core's calls answers about the step it shows
export function Inspector({ firstAnswers }: { firstAnswers: FirstAnswers }) {
  const [call, setCall] = useState<CoreCall>(calls[0])
  const [overlays, setOverlays] = useState<Overlays>(DEFAULT_OVERLAYS)
  const [camera, setCamera] = useState<CameraMode>('game')
  const onDemand = useViewerOnDemand()
  const { shown, drawOverlay } = useShownStep(call)

  const pick = (picked: CoreCall) => {
    setCall(picked)
    setOverlays(overlaysFor(picked))
    setCamera(picked.camera ?? 'game')

    onDemand.run((viewer) => {
      if (picked.step !== undefined) {
        viewer.pause()
        viewer.seek(picked.step)
      }
    })
  }

  return (
    <div className="player">
      <ViewerStage
        onDemand={onDemand}
        viewer={{ overlays, onOverlaysChange: setOverlays, camera, onCameraChange: setCamera }}
        drawOverlay={drawOverlay}
      />
      <CallPicker picked={call} onPick={pick} />
      <CodePanel label="Console" code={answerCode(call, shown, firstAnswers)} />
    </div>
  )
}

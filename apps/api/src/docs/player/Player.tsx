import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import { useCallback, useRef, useState } from 'react'
import { stillAt } from '../stills'
import { CodePanel } from './CodePanel'
import { ControlPanel } from './ControlPanel'
import { viewerCode } from './code'
import { exampleReplayPath } from './element'
import type { Moment, Settings } from './settings'
import { defaultSettings, firstStep } from './settings'

type Action = (viewer: ReplayViewerHandle) => void

// the match and its art are megabytes, so they load on the reader's first click. what that click asked for runs
// once the viewer can play
function useViewerOnDemand() {
  const [isStarted, setIsStarted] = useState(false)
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const waiting = useRef<Action | undefined>(undefined)

  // the viewer has its handle before it has the art; the still stays until there is a frame to show
  const [isDrawn, setIsDrawn] = useState(false)
  const onDraw = useCallback(() => setIsDrawn(true), [])

  const attach = useCallback((handle: ReplayViewerHandle | null) => {
    setViewer(handle)

    if (handle) {
      waiting.current?.(handle)
      waiting.current = undefined
    }
  }, [])

  const run = (action: Action) => {
    if (viewer) {
      action(viewer)

      return
    }

    waiting.current = action
    setIsStarted(true)
  }

  return { isStarted, isDrawn, onDraw, attach, run, start: () => setIsStarted(true) }
}

// the viewer as it stands before it has loaded, at firstStep
const poster = stillAt('https://api.brawltome.app/docs/stills/viewer.webp')

type PosterProps = { isLoading: boolean; onPlay: () => void }

function Poster({ isLoading, onPlay }: PosterProps) {
  return (
    <button type="button" className="player-poster" aria-label="Play the match" disabled={isLoading} onClick={onPlay}>
      <img
        src={poster.path}
        alt="A ranked 1v1 in the viewer: Teros hits Volkov with an axe"
        width={poster.width}
        height={poster.height}
      />
      <span className="player-poster-bar">
        <svg width="12" height="14" viewBox="0 0 12 14" aria-hidden="true">
          <path fill="currentColor" d="M0 0v14l12-7z" />
        </svg>
        {isLoading ? 'Loading the match' : 'Play the match'}
      </span>
    </button>
  )
}

export function Player() {
  const [settings, setSettings] = useState<Settings>(defaultSettings)
  const [hasFailed, setHasFailed] = useState(false)
  const { isStarted, isDrawn, onDraw, attach, run, start } = useViewerOnDemand()

  const change = (changed: Partial<Settings>) => {
    setSettings((current) => ({ ...current, ...changed }))
    start()
  }

  const watch = (moment: Moment) => {
    change({ moment, speed: 1 })
    run((viewer) => void viewer.playTo(moment.step, moment.options))
  }

  return (
    <div className="player">
      <div className="player-stage">
        {isStarted && (
          <ReplayViewer
            ref={attach}
            src={exampleReplayPath}
            defaultStep={firstStep}
            overlays={settings.overlays}
            onOverlaysChange={(overlays) => change({ overlays })}
            camera={settings.camera}
            onCameraChange={(camera) => change({ camera })}
            speed={settings.speed}
            onSpeedChange={(speed) => change({ speed })}
            drawOverlay={onDraw}
            onError={() => setHasFailed(true)}
          />
        )}
        {!isDrawn && !hasFailed && <Poster isLoading={isStarted} onPlay={() => run((viewer) => viewer.play())} />}
      </div>
      <ControlPanel settings={settings} onChange={change} onWatch={watch} />
      <CodePanel code={viewerCode(settings)} />
    </div>
  )
}

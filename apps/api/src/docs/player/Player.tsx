import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import { useCallback, useEffect, useRef, useState } from 'react'
import { stillAt } from '../stills'
import { CodePanel } from './CodePanel'
import { ControlPanel } from './ControlPanel'
import { viewerCode } from './code'
import { exampleReplayPath } from './element'
import type { Moment, Settings } from './settings'
import { defaultSettings, firstStep } from './settings'

type Action = (viewer: ReplayViewerHandle) => void

// the match and its art are megabytes, so they load on the reader's first click. what that click asked for runs as
// soon as the viewer takes calls, and again if its art fails and the reader has it try once more
function useViewerOnDemand() {
  const [isStarted, setIsStarted] = useState(false)
  // the viewer takes calls before it has its art; the still stays until there is a frame to show
  const [isDrawn, setIsDrawn] = useState(false)
  const viewer = useRef<ReplayViewerHandle | null>(null)
  const waiting = useRef<Action | undefined>(undefined)

  const attach = useCallback((handle: ReplayViewerHandle | null) => {
    viewer.current = handle

    if (handle) {
      waiting.current?.(handle)
    }
  }, [])

  const onDraw = useCallback(() => {
    waiting.current = undefined
    setIsDrawn(true)
  }, [])

  const run = (action: Action) => {
    if (!isDrawn) {
      waiting.current = action
    }

    if (viewer.current) {
      action(viewer.current)
    }

    setIsStarted(true)
  }

  return { isStarted, isDrawn, onDraw, attach, run, start: () => setIsStarted(true) }
}

// the still's button goes when the match is there, so whoever pressed it by keyboard lands on the viewer's own
function useFocusHandover(isDrawn: boolean) {
  const stage = useRef<HTMLDivElement>(null)
  const wasOnPoster = useRef(false)

  useEffect(() => {
    if (isDrawn && wasOnPoster.current && document.activeElement === document.body) {
      stage.current?.querySelector<HTMLButtonElement>('.btv-play')?.focus()
    }
  }, [isDrawn])

  const onPosterFocus = (hasFocus: boolean) => {
    wasOnPoster.current = hasFocus
  }

  return { stage, onPosterFocus }
}

// the viewer as it stands before it has loaded, at firstStep
const poster = stillAt('https://api.brawltome.app/docs/stills/viewer.webp')

type PosterProps = { isLoading: boolean; onPlay: () => void; onFocusChange: (hasFocus: boolean) => void }

function Poster({ isLoading, onPlay, onFocusChange }: PosterProps) {
  return (
    <button
      type="button"
      className="player-poster"
      aria-disabled={isLoading}
      onClick={isLoading ? undefined : onPlay}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
    >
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

  const { stage, onPosterFocus } = useFocusHandover(isDrawn)

  // the code shows the call for a moment until the reader sets something else
  const change = (changed: Partial<Settings>) => {
    setSettings((current) => ({ ...current, moment: undefined, ...changed }))
    start()
  }

  const watch = (moment: Moment) => {
    change({ moment, speed: 1 })
    run((viewer) => void viewer.playTo(moment.step, moment.options))
  }

  return (
    <div className="player">
      <div className="player-stage" ref={stage}>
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
        {!isDrawn && !hasFailed && (
          <Poster isLoading={isStarted} onPlay={() => run((viewer) => viewer.play())} onFocusChange={onPosterFocus} />
        )}
      </div>
      <ControlPanel settings={settings} onChange={change} onWatch={watch} />
      <CodePanel code={viewerCode(settings)} />
    </div>
  )
}

import type { ReplayTimelineInput, StageGeometry } from '@brawltome/replay-core'
import { stepAt, stepMsOf } from '@brawltome/replay-core'
import type { CSSProperties, Ref } from 'react'
import { forwardRef, useImperativeHandle, useMemo, useRef } from 'react'
import type { ArtAdapter } from './art-adapter'
import type { OverlayFrame } from './draw/draw-frame'
import type { KeyAction } from './hooks/keyboard'
import { useCanvasSize } from './hooks/use-canvas-size'
import { useControllable } from './hooks/use-controllable'
import { useFrameDrawing } from './hooks/use-frame-drawing'
import type { Playback } from './hooks/use-playback'
import { nextSpeed, usePlayback } from './hooks/use-playback'
import { usePreload } from './hooks/use-preload'
import { useViewerKeys } from './hooks/use-viewer-keys'
import type { PlayerInfo } from './match'
import { cameraFor, prepareMatch, stockPaths, withPlayers } from './match'
import type { Overlays } from './overlays'
import { overlaysWith } from './overlays'
import { plainArt } from './plain-art/plain-art'
import type { CameraMode } from './ui/Controls'
import { Controls } from './ui/Controls'
import { Hud } from './ui/Hud'
import { InputDisplay } from './ui/InputDisplay'
import { VIEWER_CSS } from './ui/styles'

export type ReplayViewerProps = {
  // what @brawltome/api-client's getTimeline returns
  timeline: ReplayTimelineInput
  // draws the players, objects and stage; plainArt() when left out. keep it the same object between renders
  art?: ArtAdapter
  // the level's camera bounds, platforms and blast zones, if the page has them. the timeline's own stage isn't read yet
  stage?: StageGeometry
  // names and colours by slot, for the HUD, the inputs and plainArt
  players?: PlayerInfo[]
  // the step shown: controlled with onStepChange, or uncontrolled from defaultStep (the match's first step)
  step?: number
  defaultStep?: number
  onStepChange?: (step: number) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (playing: boolean) => void
  // 0.25 to 2
  speed?: number
  defaultSpeed?: number
  onSpeedChange?: (speed: number) => void
  // start again at the end instead of stopping
  loop?: boolean
  camera?: CameraMode
  defaultCamera?: CameraMode
  onCameraChange?: (camera: CameraMode) => void
  // overlays left out keep their defaults: the HUD, and the planned hitboxes and launches once a timeline has them
  overlays?: Partial<Overlays>
  defaultOverlays?: Partial<Overlays>
  onOverlaysChange?: (overlays: Overlays) => void
  // how far back the trail reaches, in steps (62.5 a second)
  trailSteps?: number
  // draws over everything each frame, in level units
  drawOverlay?: (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void
  // the control bar under the stage
  controls?: boolean
  // keyboard shortcuts while the viewer has focus
  keyboard?: boolean
  // the stage's width over its height
  aspectRatio?: number
  // the art's preload failing, or a draw call throwing
  onError?: (error: Error) => void
  className?: string
  style?: CSSProperties
}

export type ReplayViewerHandle = {
  play(): void
  pause(): void
  toggle(): void
  // to a step of the timeline, clamped to the match
  seek(step: number): void
  // to a time from the match's first step
  seekTime(ms: number): void
  // a whole number of steps forwards or back; pauses
  stepBy(steps: number): void
  getStep(): number
  getCanvas(): HTMLCanvasElement | null
}

const defaultTrailSteps = 60
const gameAspectRatio = 16 / 9
const defaultArt = plainArt()

function runKeyAction(action: KeyAction, playback: Playback, stepsPerSecond: number, toggleCamera: () => void): void {
  switch (action.type) {
    case 'toggle': {
      playback.toggle()

      return
    }

    case 'step': {
      playback.stepBy(action.steps)

      return
    }

    case 'second': {
      playback.stepBy(Math.round(action.seconds * stepsPerSecond))

      return
    }

    case 'start': {
      playback.seek(-Infinity)

      return
    }

    case 'end': {
      playback.seek(Infinity)

      return
    }

    case 'speed': {
      playback.setSpeed(nextSpeed(playback.speed, action.direction))

      return
    }

    case 'camera': {
      toggleCamera()
    }
  }
}

function playersKey(players: PlayerInfo[] | undefined): string {
  return JSON.stringify(players ?? [])
}

function readPlayers(key: string): PlayerInfo[] {
  const parsed: unknown = JSON.parse(key)

  return Array.isArray(parsed) ? parsed.filter(isPlayerInfo) : []
}

function isPlayerInfo(value: unknown): value is PlayerInfo {
  return typeof value === 'object' && value !== null && 'slot' in value && typeof value.slot === 'number'
}

function useViewState(props: ReplayViewerProps) {
  const [camera, setCamera] = useControllable(props.camera, props.defaultCamera ?? 'follow', props.onCameraChange)
  const controlledOverlays = props.overlays === undefined ? undefined : overlaysWith(props.overlays)

  const [overlays, setOverlays] = useControllable(
    controlledOverlays,
    overlaysWith(props.defaultOverlays),
    props.onOverlaysChange,
  )

  return { camera, setCamera, overlays, setOverlays }
}

function ReplayViewerWithRef(props: ReplayViewerProps, ref: Ref<ReplayViewerHandle>) {
  const { timeline, stage, art = defaultArt, controls = true, keyboard = true } = props
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(stageRef)
  const preparedMatch = useMemo(() => prepareMatch(timeline, stage), [timeline, stage])
  // read back from its key, so a new array with the same players keeps the match
  const players = playersKey(props.players)
  const match = useMemo(() => withPlayers(preparedMatch, readPlayers(players)), [preparedMatch, players])
  const preload = usePreload(art, timeline, props.onError)

  const playback = usePlayback({
    ...props,
    timeline: match.timeline,
    resetKey: timeline,
    isLoading: preload === 'loading',
  })

  const { camera, setCamera, overlays, setOverlays } = useViewState(props)
  const paths = useMemo(() => (overlays.path ? stockPaths(match) : undefined), [match, overlays.path])

  const cameraTrack = useMemo(() => cameraFor(match, playback.speed), [match, playback.speed])

  useFrameDrawing({
    canvasRef,
    size,
    match,
    art,
    step: playback.step,
    camera,
    cameraTrack,
    overlays,
    paths,
    trailSteps: props.trailSteps ?? defaultTrailSteps,
    drawOverlay: props.drawOverlay,
    isReady: preload !== 'loading',
    onWaitingChange: playback.setWaiting,
    onError: props.onError,
  })

  useImperativeHandle(
    ref,
    () => ({
      play: () => playback.setPlaying(true),
      pause: () => playback.setPlaying(false),
      toggle: playback.toggle,
      seek: playback.seek,
      seekTime: (ms) => playback.seek(stepAt(match.timeline, ms)),
      stepBy: playback.stepBy,
      getStep: () => playback.step,
      getCanvas: () => canvasRef.current,
    }),
    [playback, match],
  )

  useViewerKeys(rootRef, keyboard, (action) => {
    const stepsPerSecond = 1000 / stepMsOf(match.timeline)

    runKeyAction(action, playback, stepsPerSecond, () => setCamera(camera === 'follow' ? 'stage' : 'follow'))
  })

  const aspectRatio = props.aspectRatio ?? gameAspectRatio
  const className = props.className ? `btv ${props.className}` : 'btv'

  return (
    <div ref={rootRef} className={className} style={props.style}>
      <style>{VIEWER_CSS}</style>
      <div ref={stageRef} className="btv-stage" style={{ aspectRatio: String(aspectRatio) }}>
        <canvas ref={canvasRef} className="btv-canvas" aria-label="Match replay" />
        {preload === 'loading' ? <div className="btv-status">Loading art</div> : null}
        {overlays.hud ? <Hud match={match} step={playback.step} /> : null}
      </div>
      {controls ? (
        <Controls
          match={match}
          playback={playback}
          camera={camera}
          onCameraChange={setCamera}
          overlays={overlays}
          onOverlaysChange={setOverlays}
        />
      ) : null}
      {/* under the controls, so the panels never cover the level and the toggle never moves when they appear */}
      {overlays.inputs ? <InputDisplay match={match} step={playback.step} /> : null}
    </div>
  )
}

// ReplayViewer plays a match back from a replay api timeline on a canvas, with the partner's art
export const ReplayViewer = forwardRef(ReplayViewerWithRef)

ReplayViewer.displayName = 'ReplayViewer'

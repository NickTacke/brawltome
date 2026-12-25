import type { Match, OverlayFrame, Overlays, PlayerInfo, StillOptions, ViewerArt } from '@brawltome/match-drawing'
import {
  cameraFor,
  drawStill,
  overlaysWith,
  prepareMatch,
  reportError,
  stockPaths,
  withPlayers,
} from '@brawltome/match-drawing'
import type { ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { stepAt, stepMsOf } from '@brawltome/replay-core'
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent, Ref, RefObject } from 'react'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { keyPlayback } from '../hooks/clip-steering'
import type { KeyAction } from '../hooks/keyboard'
import type { PlayToOptions, PlayToResult } from '../hooks/play-to'
import { useCanvasSize } from '../hooks/use-canvas-size'
import { useClipEscape } from '../hooks/use-clip-escape'
import { useClipPlayback } from '../hooks/use-clip-playback'
import { useControllable } from '../hooks/use-controllable'
import { useFrameDrawing } from '../hooks/use-frame-drawing'
import { useFullscreen } from '../hooks/use-fullscreen'
import { useHandPlayback } from '../hooks/use-hand-playback'
import { useHasStage } from '../hooks/use-has-stage'
import { useHeldTab } from '../hooks/use-held-tab'
import { useIdleControls } from '../hooks/use-idle-controls'
import { useIsomorphicLayoutEffect, useLatest } from '../hooks/use-latest'
import { usePicturesAhead } from '../hooks/use-pictures-ahead'
import type { Playback } from '../hooks/use-playback'
import { nextSpeed, usePlayback } from '../hooks/use-playback'
import type { PreloadState } from '../hooks/use-preload'
import type { ShownArt } from '../hooks/use-shown-art'
import { useShownArt } from '../hooks/use-shown-art'
import { useViewerKeys } from '../hooks/use-viewer-keys'
import type { Knockout } from '../knockouts'
import { knockoutsOf, nextKnockoutStep, previousKnockoutStep } from '../knockouts'
import type { ReplayMarker } from '../markers'
import { markersIn, nextMarker, previousMarker, WATCHING_MS } from '../markers'
import { headUrlsOf } from '../portraits'
import type { CameraMode } from '../ui/Controls'
import { Controls } from '../ui/Controls'
import { FrameState } from '../ui/FrameState'
import { Hud } from '../ui/Hud'
import { IdleBar } from '../ui/IdleBar'
import { InputDisplay } from '../ui/InputDisplay'
import { PlayIcon } from '../ui/icons'
import type { SeekTrack } from '../ui/PageTrack'
import type { ReplayFile } from '../ui/SaveMenu'
import type { StageNoteContent } from '../ui/StageNote'
import { StageNote } from '../ui/StageNote'
import { ViewerShell } from '../ui/ViewerShell'
import type { PageOverlay } from '../ui/ViewMenu'
import { closeUpOf } from '../video/close-up'
import { fightMomentsOf } from '../video/moments'
import type { Stretch } from '../video/stretch'
import type { MakeVideoOptions } from '../video/use-saved-video'
import { useCanSaveVideo, useSavedVideo } from '../video/use-saved-video'

// everything a page sets about how the match plays and what it shows
export type ViewOptions = {
  // the step shown: controlled with onStepChange, or uncontrolled from defaultStep (the match's first step)
  step?: number
  defaultStep?: number
  onStepChange?: (step: number) => void
  playing?: boolean
  defaultPlaying?: boolean
  onPlayingChange?: (playing: boolean) => void
  // 0.25 to 4
  speed?: number
  defaultSpeed?: number
  onSpeedChange?: (speed: number) => void
  // start again at the end instead of stopping
  loop?: boolean
  camera?: CameraMode
  defaultCamera?: CameraMode
  onCameraChange?: (camera: CameraMode) => void
  // overlays left out keep their defaults: damage and stocks on, the rest off
  overlays?: Partial<Overlays>
  defaultOverlays?: Partial<Overlays>
  onOverlaysChange?: (overlays: Overlays) => void
  // how far back the trail reaches, in steps (62.5 a second)
  trailSteps?: number
  // draws over everything each frame, in level units
  drawOverlay?: (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => void
  // gives drawOverlay a switch under this name in the View menu, off until the viewer turns it on or `defaultOn`
  overlaySwitch?: { label: string; defaultOn?: boolean }
  // the control bar under the stage
  controls?: boolean
  // the seek line in the control bar. false leaves it out, for a page with a timeline of its own under it, and an
  // element stands in its place. keep that the same between renders, and what lies on it in percent, as it is made wider
  // while a clip is picked
  track?: SeekTrack
  // keyboard shortcuts while the viewer has focus
  keyboard?: boolean
  // moments the page marks on the track, each with its own id; ones outside the match, and a second with one id, are
  // left out. N and P move between them instead of the KOs, also with the controls off
  markers?: readonly ReplayMarker[]
  // the marker drawn stronger, such as the moment the page is showing
  activeMarker?: string
  // a marker picked on the track or with N and P, once the viewer has moved to its step (or asked to, through
  // onStepChange, when the page controls the step)
  onMarkerSelect?: (id: string) => void
  // the stage's width over its height
  aspectRatio?: number
  // a seek the viewer's own controls or keys made, with the step it moved to (or asked for, when the page owns step):
  // the track, a key, a marker, play at the end starting again. before onMarkerSelect. not the clock, nor the handle
  onSeek?: (step: number) => void
  // the clip being picked in the save menu, each time it moves, and null once it is saved or cancelled: for a page with a
  // timeline of its own, which moves it with the handle's setClip
  onClipChange?: (clip: Stretch | null) => void
  // the match's own .replay file, for a page that has it: one more row in the save menu
  replayFile?: ReplayFile
  // the replay failing to load, the art failing, a video that can't be saved or a draw call throwing
  onError?: (error: Error) => void
  // whether the match's art is there, for a page that draws pictures with drawStill
  onArtStateChange?: (state: PreloadState) => void
  className?: string
  style?: CSSProperties
  // the page's own content, under the control bar inside the viewer, so it goes fullscreen with it
  children?: ReactNode
}

export type MatchPlayerProps = ViewOptions & {
  timeline: ReplayTimelineInput
  // the match's own art; left out while it is still drawn, or when it never will be. keep it the same object between
  // renders
  art?: ViewerArt
  // plays the match until its art has loaded, and for good when that fails. keep it the same object too
  standIn?: ViewerArt
  // how long the art may load before the stand-in plays instead
  standInAfterMs?: number
  // false for a match whose art never comes
  isArtComing?: boolean
  players: PlayerInfo[]
  // the map's picture, which the stage shows until the level can be drawn
  mapPictureUrl?: string | null
  // what the stage says while the match plays, given whether the art is loading, there or failed
  noteFor?: (artState: PreloadState) => StageNoteContent | undefined
  // loads the art again after it failed
  onRetry?: () => void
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
  // plays from options.from (else the shown step) and pauses exactly on step, the last options.slowMs of match time
  // slowed. settles 'arrived' there, or 'interrupted' by a seek, a pause, another playTo or a new replay
  playTo(step: number, options?: PlayToOptions): Promise<PlayToResult>
  getStep(): number
  getCanvas(): HTMLCanvasElement | null
  // draws any moment of the match on another canvas, in the match's own art, without moving the replay. false while
  // some of that art is still on its way
  drawStill(canvas: HTMLCanvasElement, options: StillOptions): boolean
  // moves the clip being picked, kept inside the match and at least a second long, and answers where it went. null
  // while none is picked
  setClip(clip: Stretch): Stretch | null
  // makes an mp4 of the match, or of a clip of it, as the viewer shows it now. nothing is downloaded. rejects before
  // the match's art has loaded, once the replay or that art is gone, and where canMakeVideo is false
  makeVideo(options?: MakeVideoOptions): Promise<Blob>
}

const defaultTrailSteps = 60
const noRetry = () => undefined
const noMarkers: ReplayMarker[] = []
// while nothing can draw the match yet, nothing is drawn
const noArt: ViewerArt = { drawPlayer: () => undefined }

export const GAME_ASPECT_RATIO = 16 / 9

type KeyContext = {
  playback: Playback
  timeline: Timeline
  knockouts: Knockout[]
  markers: ReplayMarker[]
  onMarkerSelect: ((id: string) => void) | undefined
  toggleCamera: () => void
  toggleFullscreen: () => void
}

function jumpToMarker(context: KeyContext, direction: -1 | 1): void {
  const { playback, markers } = context
  const watchingSteps = WATCHING_MS / stepMsOf(context.timeline)

  const marker =
    direction === 1 ? nextMarker(markers, playback.step) : previousMarker(markers, playback.step, watchingSteps)

  if (marker) {
    playback.seek(marker.step)
    context.onMarkerSelect?.(marker.id)
  }
}

function jumpToKnockout(context: KeyContext, direction: -1 | 1): void {
  const { playback, timeline, knockouts } = context
  const pick = direction === 1 ? nextKnockoutStep : previousKnockoutStep
  const step = pick(timeline, knockouts, playback.step)

  if (step !== undefined) {
    playback.seek(step)
  }
}

function runKeyAction(action: KeyAction, context: KeyContext): void {
  const { playback } = context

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
      playback.stepBy(Math.round((action.seconds * 1000) / stepMsOf(context.timeline)))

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
      context.toggleCamera()

      return
    }

    case 'fullscreen': {
      context.toggleFullscreen()

      return
    }

    // the page's markers when it gives any, else the KOs
    case 'knockout': {
      const jump = context.markers.length > 0 ? jumpToMarker : jumpToKnockout

      jump(context, action.direction)
    }
  }
}

function playersKey(players: PlayerInfo[]): string {
  return JSON.stringify(players)
}

function readPlayers(key: string): PlayerInfo[] {
  const parsed: unknown = JSON.parse(key)

  return Array.isArray(parsed) ? parsed.filter(isPlayerInfo) : []
}

function isPlayerInfo(value: unknown): value is PlayerInfo {
  return typeof value === 'object' && value !== null && 'slot' in value && typeof value.slot === 'number'
}

function useViewState(props: ViewOptions) {
  const [camera, setCamera] = useControllable(props.camera, props.defaultCamera ?? 'game', props.onCameraChange)
  const { overlays: given } = props
  // the same object while the page passes the same one, or each render of the page draws the frame again
  const controlledOverlays = useMemo(() => (given === undefined ? undefined : overlaysWith(given)), [given])

  const [overlays, setOverlays] = useControllable(
    controlledOverlays,
    overlaysWith(props.defaultOverlays),
    props.onOverlaysChange,
  )

  return { camera, setCamera, overlays, setOverlays }
}

function usePageOverlay({ drawOverlay, overlaySwitch }: ViewOptions): PageOverlay | undefined {
  const [chosen, setChosen] = useState<boolean>()

  if (!drawOverlay || !overlaySwitch) {
    return undefined
  }

  return { label: overlaySwitch.label, isOn: chosen ?? overlaySwitch.defaultOn ?? false, onChange: setChosen }
}

function useMatch(timeline: ReplayTimelineInput, players: PlayerInfo[]) {
  const preparedMatch = useMemo(() => prepareMatch(timeline), [timeline])
  // read back from its key, so a new array with the same players keeps the match
  const key = useMemo(() => playersKey(players), [players])

  return useMemo(() => withPlayers(preparedMatch, readPlayers(key)), [preparedMatch, key])
}

function useArtStateReport(state: PreloadState, onChange: ViewOptions['onArtStateChange']): void {
  const onChangeRef = useLatest(onChange)

  useEffect(() => {
    onChangeRef.current?.(state)
  }, [state, onChangeRef])
}

// art that failed to load: the same frame, with a way to load it again
function DrawFailed(props: MatchPlayerProps) {
  const message = { copy: "Couldn't draw this match.", match: null, canRetry: props.onRetry !== undefined }

  const bar =
    props.controls === false ? null : <IdleBar durationMs={null} isOnItsWay={false} track={props.track ?? true} />

  return (
    <ViewerShell
      className={props.className}
      style={props.style}
      aspectRatio={props.aspectRatio ?? GAME_ASPECT_RATIO}
      stage={<FrameState message={message} onRetry={props.onRetry ?? noRetry} hasBar={props.controls !== false} />}
      bar={bar}
    >
      {props.children}
    </ViewerShell>
  )
}

type PlayerStageProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  rootRef: RefObject<HTMLDivElement | null>
  playback: Playback
  match: Match
  hasControls: boolean
  isReady: boolean
  // behind what a canvas draws while its level isn't drawn yet
  pictureUrl: string | null
  note: StageNoteContent | undefined
  overlays: Overlays
  knockouts: Knockout[]
  // the controls over a fullscreen stage have gone
  isIdle: boolean
}

// the canvas and what sits on it. a click on the stage plays or pauses, as a video does, unless the host runs its own
// controls
function PlayerStage(props: PlayerStageProps) {
  const { playback, match, overlays, hasControls } = props
  const hasStarted = playback.playing || playback.step > match.timeline.startStep
  const isShowingStart = hasControls && props.isReady && !hasStarted

  // a click that closes a menu only closes it, as it does on a video, and a finger on a stage without its
  // controls only brings them back
  const isForControlsRef = useRef(false)

  const onPointerDown = (event: ReactPointerEvent) => {
    const isClosingMenu = Boolean(props.rootRef.current?.querySelector('.btv-menu-panel'))
    const isWakingControls = props.isIdle && event.pointerType === 'touch'

    isForControlsRef.current = isClosingMenu || isWakingControls
  }

  const onClick = () => {
    if (!isForControlsRef.current) {
      playback.toggle()
    }
  }

  // the start button goes once the match plays, so focus moves to the bar's play button and the keys keep working
  const start = () => {
    playback.toggle()
    props.rootRef.current?.querySelector<HTMLButtonElement>('.btv-play')?.focus()
  }

  return (
    <>
      <canvas
        ref={props.canvasRef}
        className="btv-canvas"
        // the canvas's own background, so the picture can never lie over what is drawn on it or take its presses
        style={props.pictureUrl ? { backgroundImage: `url(${JSON.stringify(props.pictureUrl)})` } : undefined}
        aria-label="Match replay"
        data-clickable={hasControls}
        onPointerDown={hasControls ? onPointerDown : undefined}
        onClick={hasControls ? onClick : undefined}
      />
      {props.isReady ? (
        <Hud match={match} overlays={overlays} knockouts={props.knockouts} step={playback.step} />
      ) : null}
      {props.note ? <StageNote {...props.note} /> : null}
      {isShowingStart ? (
        <button type="button" className="btv-start" aria-label="Play match" onClick={start}>
          <PlayIcon />
        </button>
      ) : null}
      {/* over the stage's bottom edge, so the page never grows when they are turned on */}
      {overlays.inputs && match.has.inputs ? <InputDisplay match={match} step={playback.step} /> : null}
    </>
  )
}

// tells art that takes the match over from the stand-in, before its first frame is drawn, that the stand-in's players
// are what is on the canvas
function useTakeOver(shown: ShownArt): void {
  const wasStandInRef = useRef(false)
  const { drawn, isStandIn } = shown

  useIsomorphicLayoutEffect(() => {
    if (wasStandInRef.current && !isStandIn) {
      drawn?.takeOver?.()
    }

    wasStandInRef.current = isStandIn
  }, [drawn, isStandIn])
}

function MatchPlayerWithRef(props: MatchPlayerProps, ref: Ref<ReplayViewerHandle>) {
  const { timeline, art, controls = true, keyboard = true } = props
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const size = useCanvasSize(stageRef)
  const match = useMatch(timeline, props.players)
  const { standIn, standInAfterMs = 0 } = props
  const shown = useShownArt({ art, standIn, standInAfterMs, timeline, onError: props.onError })
  const drawingArt = shown.drawn ?? shown.stageOnly
  const artState = art || props.isArtComing !== false ? shown.artState : 'failed'
  const fullscreen = useFullscreen(rootRef)
  const aspectRatio = props.aspectRatio ?? GAME_ASPECT_RATIO
  // fullscreen fills the screen, whatever its shape, and the camera shows as much more of the level as fits
  const isMeasured = size.width > 0 && size.height > 0
  const shownRatio = fullscreen.isFullscreen && isMeasured ? size.width / size.height : aspectRatio

  const withinRef = useRef<Stretch | null>(null)

  const playback = usePlayback({
    ...props,
    withinRef,
    timeline: match.timeline,
    resetKey: timeline,
    isLoading: shown.drawn === null,
  })

  const byHand = useHandPlayback(playback, props.onSeek)
  const { camera, setCamera, overlays, setOverlays } = useViewState(props)
  const pageOverlay = usePageOverlay(props)
  const headUrls = useMemo(() => headUrlsOf(match, overlays), [match, overlays])
  const knockouts = useMemo(() => knockoutsOf(match.timeline, match.slots), [match])
  const moments = useMemo(() => fightMomentsOf(match, knockouts), [match, knockouts])
  const markers = useMemo(() => markersIn(match.timeline, props.markers ?? noMarkers), [match, props.markers])
  const paths = useMemo(() => (overlays.path ? stockPaths(match) : undefined), [match, overlays.path])
  const cameraTrack = useMemo(() => cameraFor(match, playback.speed, shownRatio), [match, playback.speed, shownRatio])
  const { isIdle, isWaking } = useIdleControls(rootRef, fullscreen.isFullscreen && playback.playing)

  const hasStage = useHasStage(drawingArt)
  const { trailSteps = defaultTrailSteps } = props
  const drawOverlay = pageOverlay && !pageOverlay.isOn ? undefined : props.drawOverlay
  const canSaveVideo = useCanSaveVideo()
  // a stand-in's tiles are no video of the match
  const videoArt = shown.isStandIn ? null : shown.drawn

  useTakeOver(shown)

  usePicturesAhead(headUrls)

  useArtStateReport(artState, props.onArtStateChange)

  const hasFullNames = useHeldTab(rootRef, keyboard, overlays.names)

  useFrameDrawing({
    canvasRef,
    size,
    match,
    art: drawingArt ?? noArt,
    step: playback.step,
    camera,
    cameraTrack,
    overlays,
    paths,
    trailSteps,
    drawOverlay,
    isReady: drawingArt !== null,
    isStageOnly: shown.drawn === null,
    arePortraits: shown.isStandIn,
    hasFullNames,
    onWaitingChange: playback.setWaiting,
    onError: props.onError,
  })

  // one handle for as long as the replay shows, so a page that keeps it in state isn't handed a new one each frame
  const playbackRef = useLatest(playback)
  const timelineRef = useLatest(match.timeline)

  const stillRef = useLatest((canvas: HTMLCanvasElement, options: StillOptions) => {
    const cameraView = cameraTrack.at(options.step) ?? match.bounds
    const onError = (error: Error) => reportError(props.onError, error)

    if (shown.drawn === null) {
      return false
    }

    // art that plays a match never says a sheet is on its way, which a picture has to
    const art = shown.drawn.forStills ?? shown.drawn

    const isWhole = drawStill(canvas, { match, art, cameraView, onError }, options)

    if (options.isMoving) {
      return isWhole
    }

    // a match starts without a map or a portrait that is slow, and a picture of it is drawn again once that is there
    return isWhole && !shown.drawn.arePicturesComing?.()
  })

  const video = useSavedVideo(match, videoArt, {
    onError: props.onError,
    onClipChange: props.onClipChange,
    // read once a video is asked for, as the font's computed style is slow to read every frame
    getSource: () =>
      videoArt && {
        match,
        art: videoArt,
        knockouts,
        overlays,
        camera,
        trailSteps,
        drawOverlay,
        fontFamily: canvasRef.current ? getComputedStyle(canvasRef.current).fontFamily : 'sans-serif',
      },
  })

  useClipPlayback({ state: video.state, playback: byHand, resetKey: timeline, withinRef })

  useClipEscape(rootRef, video.state.status === 'picking' || video.state.status === 'failed', video.cancel)

  const videoRef = useLatest(video)

  useImperativeHandle(
    ref,
    () => ({
      play: () => playbackRef.current.setPlaying(true),
      pause: () => playbackRef.current.setPlaying(false),
      toggle: () => playbackRef.current.toggle(),
      seek: (step) => playbackRef.current.seek(step),
      seekTime: (ms) => playbackRef.current.seek(stepAt(timelineRef.current, ms)),
      stepBy: (steps) => playbackRef.current.stepBy(steps),
      playTo: (step, options) => playbackRef.current.playTo(step, options),
      getStep: () => playbackRef.current.step,
      getCanvas: () => canvasRef.current,
      drawStill: (canvas, options) => stillRef.current(canvas, options),
      setClip: (clip) => videoRef.current.setClip(clip),
      makeVideo: (options) => videoRef.current.make(options),
    }),
    [playbackRef, timelineRef, stillRef, videoRef],
  )

  useViewerKeys(rootRef, keyboard, (action) => {
    runKeyAction(action, {
      playback: keyPlayback({ playback: byHand, video, timeline: match.timeline }),
      timeline: match.timeline,
      knockouts,
      markers,
      onMarkerSelect: props.onMarkerSelect,
      toggleCamera: () => setCamera(camera === 'game' ? 'stage' : 'game'),
      toggleFullscreen: fullscreen.toggle,
    })
  })

  // art that failed with nothing to stand in for it leaves the match with nothing to draw it
  if (shown.artState === 'failed' && !standIn) {
    return <DrawFailed {...props} />
  }

  // beside the time in the bar, or on the stage for a viewer without one
  const note = shown.drawn ? props.noteFor?.(shown.artState) : undefined

  const stage = (
    <PlayerStage
      canvasRef={canvasRef}
      rootRef={rootRef}
      playback={byHand}
      match={match}
      hasControls={controls}
      isReady={shown.drawn !== null}
      pictureUrl={hasStage ? null : (props.mapPictureUrl ?? null)}
      note={controls ? undefined : note}
      overlays={overlays}
      knockouts={knockouts}
      isIdle={isIdle}
    />
  )

  const drawMoment = (canvas: HTMLCanvasElement, step: number, slots: number[] = []) =>
    stillRef.current(canvas, { step, view: closeUpOf(match, slots, step, canvas.width / canvas.height) })

  const bar = controls ? (
    <Controls
      match={match}
      art={artState === 'failed' ? undefined : art}
      playback={byHand}
      knockouts={knockouts}
      marked={{ markers, activeMarker: props.activeMarker, onMarkerSelect: props.onMarkerSelect }}
      fullscreen={fullscreen}
      camera={camera}
      onCameraChange={setCamera}
      overlays={overlays}
      onOverlaysChange={setOverlays}
      pageOverlay={pageOverlay}
      track={props.track ?? true}
      note={note}
      video={canSaveVideo && videoArt ? video : undefined}
      moments={moments}
      drawMoment={drawMoment}
      replayFile={props.replayFile}
    />
  ) : null

  return (
    <ViewerShell
      rootRef={rootRef}
      stageRef={stageRef}
      className={props.className}
      style={props.style}
      aspectRatio={aspectRatio}
      stage={stage}
      bar={bar}
      isIdle={isIdle}
      isWaking={isWaking}
    >
      {props.children}
    </ViewerShell>
  )
}

// MatchPlayer plays a replay's timeline on a canvas, in the art it is given
export const MatchPlayer = forwardRef(MatchPlayerWithRef)

MatchPlayer.displayName = 'MatchPlayer'

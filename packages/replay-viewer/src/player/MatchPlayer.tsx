import type {
  Match,
  OverlayFrame,
  Overlays,
  PlayerInfo,
  ShownOverlays,
  StillOptions,
  ViewerArt,
} from '@brawltome/match-drawing'
import {
  cameraFor,
  drawStill,
  overlaysWith,
  prefersStill,
  prepareMatch,
  reportError,
  sidekicksFor,
  stockPaths,
  wholeStageView,
  withPlayers,
} from '@brawltome/match-drawing'
import type { ReplayTimelineInput, Timeline } from '@brawltome/replay-core'
import { stepAt, stepMsOf } from '@brawltome/replay-core'
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent, Ref, RefObject } from 'react'
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { keyPlayback } from '../hooks/clip-steering'
import type { KeyAction } from '../hooks/keyboard'
import type { PlayToOptions, PlayToResult } from '../hooks/play-to'
import type { Skip } from '../hooks/skips'
import { ownSkip } from '../hooks/skips'
import { muteToggled } from '../hooks/sound-settings'
import { useCanvasSize } from '../hooks/use-canvas-size'
import { useClipEscape } from '../hooks/use-clip-escape'
import { useClipPlayback } from '../hooks/use-clip-playback'
import { useControllable } from '../hooks/use-controllable'
import { useFrameDrawing } from '../hooks/use-frame-drawing'
import { useFullscreen } from '../hooks/use-fullscreen'
import { useHandPlayback } from '../hooks/use-hand-playback'
import { useHasStage } from '../hooks/use-has-stage'
import { useHasStarted } from '../hooks/use-has-started'
import { useHeldTab } from '../hooks/use-held-tab'
import { useIdleControls } from '../hooks/use-idle-controls'
import { useIsomorphicLayoutEffect, useLatest } from '../hooks/use-latest'
import { useLingering } from '../hooks/use-lingering'
import { useMatchSound } from '../hooks/use-match-sound'
import { useOpening } from '../hooks/use-opening'
import { usePicturesAhead } from '../hooks/use-pictures-ahead'
import type { Playback } from '../hooks/use-playback'
import { nextSpeed, usePlayback } from '../hooks/use-playback'
import type { PreloadState } from '../hooks/use-preload'
import type { ShownArt } from '../hooks/use-shown-art'
import { useShownArt } from '../hooks/use-shown-art'
import { useViewerKeys } from '../hooks/use-viewer-keys'
import type { Knockout } from '../knockouts'
import { knockoutsOf } from '../knockouts'
import type { ReplayMarker } from '../markers'
import { markersIn } from '../markers'
import { headUrlsOf } from '../portraits'
import type { CameraMode } from '../ui/Controls'
import { Controls } from '../ui/Controls'
import { Hud } from '../ui/Hud'
import { InputDisplay } from '../ui/InputDisplay'
import type { SeekTrack } from '../ui/PageTrack'
import type { MomentLink, ReplayFile } from '../ui/SaveMenu'
import type { StageNoteContent } from '../ui/StageNote'
import { StageNote } from '../ui/StageNote'
import { StartButton } from '../ui/StartButton'
import { ViewerShell } from '../ui/ViewerShell'
import type { DrawCamera, DrawSample, PageOverlay } from '../ui/ViewMenu'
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
  // gives drawOverlay a switch under this name in the View menu, off until the viewer turns it on or `defaultOn`.
  // onChange hears each turn
  overlaySwitch?: { label: string; defaultOn?: boolean; onChange?: (isOn: boolean) => void }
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
  // what the two buttons after play and N and P go to, for a page with stops of its own. left out, that is the markers,
  // or the KOs without any. false leaves the buttons out
  skip?: Skip | false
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
  // the address that opens the match at a time, in whole ms from its first step, for a page that has one: a row in the save
  // menu that copies the link to the moment shown
  momentLink?: MomentLink
  // the folder of the game's sounds. with it, a match that has its sounds plays them and gets a sound menu
  soundLibraryUrl?: string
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
  // plays a match without art of its own, or whose art failed. keep it the same object too
  standIn?: ViewerArt
  // the match stays closed until its art can draw it, rather than open with the stand-in
  waitsForArt?: boolean
  // what stands on the stage while the match is closed
  waitingStage?: ReactNode
  // how much of what the match needs to open is there, 0 to 1; left out while nobody knows
  openingShare?: number
  // false for a match whose art never comes
  isArtComing?: boolean
  players: PlayerInfo[]
  // the map's picture, which the stage shows until the level can be drawn
  mapPictureUrl?: string | null
  // what the stage says while the match plays, given whether the art is loading, there or failed
  noteFor?: (artState: PreloadState) => StageNoteContent | undefined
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
const noMarkers: ReplayMarker[] = []
// while nothing can draw the match yet, nothing is drawn
const noArt: ViewerArt = { drawPlayer: () => undefined }

export const GAME_ASPECT_RATIO = 16 / 9

type KeyContext = {
  playback: Playback
  timeline: Timeline
  skip: Skip
  toggleCamera: () => void
  toggleFullscreen: () => void
  // none for a match without sound
  toggleMute: (() => void) | undefined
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

    case 'mute': {
      context.toggleMute?.()

      return
    }

    case 'knockout': {
      context.skip.onSkip(action.direction)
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

// what a menu's picture shows in place of what is switched on
type SampledOverlays = Pick<ShownOverlays, 'overlays' | 'paths' | 'drawOverlay'>

// a still can't shake, so it shows the picture twice, as a shake looks to the eye
function drawShaken(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d')

  if (ctx) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 0.5
    ctx.drawImage(canvas, canvas.width * 0.045, canvas.height * -0.04)
    ctx.restore()
  }
}

// what a page draws is sized by how large its canvas shows, too large for a tile. off the page all of its pixels count
function drawnOffPage(canvas: HTMLCanvasElement, draw: (canvas: HTMLCanvasElement) => boolean): boolean {
  const copy = document.createElement('canvas')

  copy.width = canvas.width
  copy.height = canvas.height

  const isWhole = draw(copy)

  canvas.getContext('2d')?.drawImage(copy, 0, 0)

  return isWhole
}

function usePageOverlay({ drawOverlay, overlaySwitch }: ViewOptions): PageOverlay | undefined {
  const [chosen, setChosen] = useState<boolean>()

  if (!drawOverlay || !overlaySwitch) {
    return undefined
  }

  const onChange = (isOn: boolean) => {
    setChosen(isOn)
    overlaySwitch.onChange?.(isOn)
  }

  return { label: overlaySwitch.label, isOn: chosen ?? overlaySwitch.defaultOn ?? false, onChange }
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

type PlayerStageProps = {
  canvasRef: RefObject<HTMLCanvasElement | null>
  rootRef: RefObject<HTMLDivElement | null>
  playback: Playback
  match: Match
  hasControls: boolean
  // the match can't be shown yet
  isClosed: boolean
  waitingStage: ReactNode
  openingShare: number | undefined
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
  const { isClosed } = props
  const { startStep } = match.timeline
  const hasStarted = useHasStarted({ step: playback.step, startStep, isPlaying: playback.playing, isClosed })
  const closed = useLingering(isClosed, 260)
  const startButton = useLingering(hasControls && !hasStarted, 180)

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

  // the start button goes once the match plays, also when it was pressed before the match could, so focus moves to the
  // bar's play button and the keys keep working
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
      {props.isClosed ? null : (
        <Hud match={match} overlays={overlays} knockouts={props.knockouts} step={playback.step} />
      )}
      {closed.isMounted ? (
        <div className="btv-closed" data-leaving={closed.isLeaving} aria-hidden={closed.isLeaving}>
          {props.waitingStage}
        </div>
      ) : null}
      {props.note ? <StageNote {...props.note} /> : null}
      {startButton.isMounted ? (
        <StartButton
          isWaiting={props.isClosed}
          isPlaying={playback.playing}
          isLeaving={startButton.isLeaving}
          share={props.openingShare}
          onClick={start}
        />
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
  const { standIn, waitsForArt = false } = props
  const shown = useShownArt({ art, standIn, waitsForArt, timeline, onError: props.onError })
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

  const sound = useMatchSound({
    sounds: timeline.sounds,
    // without the controls nobody could turn it off
    libraryUrl: controls ? props.soundLibraryUrl : undefined,
    timeline: match.timeline,
    playback,
    onError: props.onError,
  })

  const { isOpen, onWaitingChange } = useOpening(timeline, playback.setWaiting)
  const isClosed = shown.drawn === null || !isOpen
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

  const hasStage = useHasStage(shown.drawn)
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
    art: shown.drawn ?? noArt,
    step: playback.step,
    camera,
    cameraTrack,
    overlays,
    paths,
    trailSteps,
    drawOverlay,
    isReady: shown.drawn !== null,
    arePortraits: shown.isStandIn,
    hasFullNames,
    onWaitingChange,
    onError: props.onError,
  })

  // one handle for as long as the replay shows, so a page that keeps it in state isn't handed a new one each frame
  const playbackRef = useLatest(playback)
  const timelineRef = useLatest(match.timeline)

  // read once, as a computed style is slow to read every frame
  const stageFontRef = useRef<string | null>(null)

  const stageFont = () => {
    if (!stageFontRef.current && canvasRef.current) {
      stageFontRef.current = getComputedStyle(canvasRef.current).fontFamily
    }

    return stageFontRef.current ?? undefined
  }

  const stillRef = useLatest((canvas: HTMLCanvasElement, options: StillOptions, sampled?: SampledOverlays) => {
    const cameraView = cameraTrack.at(options.step) ?? match.bounds
    const onError = (error: Error) => reportError(props.onError, error)

    if (shown.drawn === null) {
      return false
    }

    // art that plays a match may show an earlier pose while a sheet is on its way, which a picture mustn't
    const art = shown.drawn.forStills ?? shown.drawn

    const over: ShownOverlays = {
      overlays,
      paths,
      trailSteps,
      drawOverlay,
      sidekicks:
        overlays.sidekicks || sampled?.overlays.sidekicks
          ? sidekicksFor(match, cameraTrack, overlays.stage)
          : undefined,
      isShaking: overlays.shake && options.isMoving === true && !prefersStill(),
      fontFamily: stageFont(),
      ...sampled,
    }

    const isWhole = drawStill(canvas, { match, art, cameraView, onError, shown: over }, options)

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

  const steered = keyPlayback({ playback: byHand, video, timeline: match.timeline })
  const { onMarkerSelect } = props
  const ownSkips = ownSkip({ playback: steered, timeline: match.timeline, knockouts, markers, onMarkerSelect })
  const skip = props.skip || ownSkips
  const hasSkips = props.skip !== false && (props.skip !== undefined || markers.length + knockouts.length > 0)

  useViewerKeys(rootRef, keyboard, (action) => {
    runKeyAction(action, {
      playback: steered,
      timeline: match.timeline,
      skip,
      toggleCamera: () => setCamera(camera === 'game' ? 'stage' : 'game'),
      toggleFullscreen: fullscreen.toggle,
      toggleMute: sound && (() => sound.onChange(muteToggled(sound.settings))),
    })
  })

  // beside the time in the bar, or on the stage for a viewer without one
  const note = isClosed ? undefined : props.noteFor?.(shown.artState)

  const stage = (
    <PlayerStage
      canvasRef={canvasRef}
      rootRef={rootRef}
      playback={byHand}
      match={match}
      hasControls={controls}
      isClosed={isClosed}
      waitingStage={props.waitingStage}
      openingShare={shown.drawn ? undefined : props.openingShare}
      pictureUrl={hasStage ? null : (props.mapPictureUrl ?? null)}
      note={controls ? undefined : note}
      overlays={overlays}
      knockouts={knockouts}
      isIdle={isIdle}
    />
  )

  const drawMoment = (canvas: HTMLCanvasElement, step: number, slots: number[] = []) =>
    stillRef.current(canvas, { step, view: closeUpOf(match, slots, step, canvas.width / canvas.height) })

  // what stands in for the art is drawn over once the art is there
  const isFinalArt = !shown.isStandIn || artState !== 'loading'

  // a picture of the match with nothing but one overlay on it, for the menu that switches it
  const drawSample: DrawSample = (canvas, name, { step, slots, room }) => {
    const isPages = name === 'page'

    const sampled: SampledOverlays = {
      overlays: overlaysWith({ hud: false, ...(isPages ? {} : { [name]: true }) }),
      paths: name === 'path' ? stockPaths(match) : undefined,
      drawOverlay: isPages ? props.drawOverlay : undefined,
    }

    const shape = canvas.width / canvas.height
    const view = closeUpOf(match, slots, step, shape, room) ?? wholeStageView(match, name === 'stage')

    const drawOn = (target: HTMLCanvasElement) =>
      stillRef.current(target, { step, view, showOverlays: true, showBubbles: false }, sampled) && isFinalArt

    if (isPages) {
      return drawnOffPage(canvas, drawOn)
    }

    const isWhole = drawOn(canvas)

    if (name === 'shake') {
      drawShaken(canvas)
    }

    return isWhole
  }

  const drawCamera: DrawCamera = (canvas, mode) =>
    stillRef.current(canvas, {
      step: playback.step,
      view: mode === 'stage' ? wholeStageView(match, false) : undefined,
    }) && isFinalArt

  const bar = controls ? (
    <Controls
      match={match}
      art={artState === 'failed' ? undefined : art}
      playback={byHand}
      skip={hasSkips ? skip : undefined}
      knockouts={knockouts}
      marked={{ markers, activeMarker: props.activeMarker, onMarkerSelect }}
      fullscreen={fullscreen}
      camera={camera}
      onCameraChange={setCamera}
      overlays={overlays}
      onOverlaysChange={setOverlays}
      pageOverlay={pageOverlay}
      sound={sound}
      track={props.track ?? true}
      note={note}
      video={canSaveVideo && videoArt ? video : undefined}
      moments={moments}
      drawMoment={drawMoment}
      drawSample={drawSample}
      drawCamera={drawCamera}
      replayFile={props.replayFile}
      momentLink={props.momentLink}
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

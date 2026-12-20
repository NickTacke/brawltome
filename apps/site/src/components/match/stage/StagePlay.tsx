import type { MatchInsights, Moment, StageBox, StageTrail } from '@brawltome/contracts'
import type { CSSProperties, ReactNode } from 'react'
import { memo, useMemo } from 'react'
import { AnimatedPoses } from './AnimatedPoses'
import { backgroundUrlOf } from './background-url'
import { drawnBodiesOf } from './body-ring'
import type { CameraMode } from './camera-mode'
import { KoMarkers } from './KoMarkers'
import { MomentRing } from './MomentRing'
import { PlayEffects } from './PlayEffects'
import type { Camera } from './play-camera'
import { boxInFrame, inFrame, StageViewContext } from './play-camera'
import type { Pose } from './pose'
import { posesAt } from './pose'
import type { TimeWindow } from './StagePicture'
import { StageBackdrop, StagePicture } from './StagePicture'
import { StageSpinner } from './StageSpinner'
import { cameraNow, cameraPathKey } from './stage-camera'
import { TokenPoses } from './TokenPoses'
import { useCameraBlend } from './use-camera-blend'
import type { Legends } from './use-legends'
import { useMapArt } from './use-map-art'

// only what sits on top changes from frame to frame
const StillStage = memo(StagePicture)
const noTrails: StageTrail[] = []
const noSlots: number[] = []
const ignoreBuffering = () => undefined
// the picture runs to a phone's edges, so its corners are square there
const stageWindow = 'relative aspect-video overflow-hidden rounded-lg bg-black/[0.14] phone:rounded-none'

type StagePlayProps = {
  insights: MatchInsights
  legends: Legends
  timeMs: number
  cameraMode: CameraMode
  selectedSlot: number
  // ringed where it is about to happen
  watched?: Moment | null
  // moves with the players; replaces the watched moment's ring
  stageOverlay?: ReactNode
  // the controls over the stage, which place the legends note among them
  deck?: (legendsNote: ReactNode) => ReactNode
  trails?: StageTrail[]
  shownSlots?: number[]
  window?: TimeWindow | null
  // while the moment on screen waits for its art
  onBuffering?: (isBuffering: boolean) => void
  isPlaying: boolean
}

// one transform on the whole layer is cheap to change every frame
function pictureStyle(box: StageBox, camera: Camera): CSSProperties {
  const place = boxInFrame(box, camera)

  return { transform: `translate(${place.x * 100}%, ${place.y * 100}%) scale(${place.width})` }
}

// placed rather than scaled, so marks follow the camera but keep their own size
function markLayerStyle(box: StageBox, camera: Camera): CSSProperties {
  const place = boxInFrame(box, camera)

  return {
    left: `${place.x * 100}%`,
    top: `${place.y * 100}%`,
    width: `${place.width * 100}%`,
    height: `${place.height * 100}%`,
  }
}

// will-change only while playing: the browser keeps a copy drawn at an earlier zoom, which looks soft when paused
function pictureClass(isPlaying: boolean): string {
  const place = 'absolute inset-0 origin-top-left'

  return isPlaying ? `${place} will-change-transform` : place
}

function LegendsNote({ state }: { state: Legends['state'] }) {
  if (state !== 'drawing' && state !== 'unavailable') {
    return null
  }

  const text = state === 'drawing' ? 'Drawing legends…' : 'Legends unavailable for this match'

  return <span className="rounded-sm bg-ink/80 px-1.5 text-xs leading-5 text-soft">{text}</span>
}

type PlayersProps = Pick<StagePlayProps, 'legends' | 'timeMs' | 'selectedSlot' | 'onBuffering'> & {
  insights: MatchInsights
  poses: Pose[]
  camera: Camera
}

function Players({ insights, legends, poses, camera, timeMs, selectedSlot, onBuffering }: PlayersProps) {
  const { replay, timeline } = legends
  const drawn = useMemo(() => (replay && timeline ? { replay, timeline } : null), [replay, timeline])

  if (legends.state !== 'ready' || !drawn) {
    const framed = poses.map((pose) => inFrame(pose, insights.insights.stage.box, camera))

    return <TokenPoses poses={framed} players={insights.summary.players} selectedSlot={selectedSlot} />
  }

  return (
    <AnimatedPoses
      match={drawn}
      poses={poses}
      selectedSlot={selectedSlot}
      box={insights.insights.stage.box}
      camera={camera}
      timeMs={timeMs}
      onBuffering={onBuffering ?? ignoreBuffering}
    />
  )
}

export function StagePlay(props: StagePlayProps) {
  const { insights, legends, timeMs } = props
  const { stage } = insights.insights
  const source = { mode: props.cameraMode, legends, stage }
  const camera = useCameraBlend(cameraNow(source, timeMs), cameraPathKey(source))
  const poses = legends.timeline ? posesAt(legends.timeline, stage.box, timeMs) : []
  const backgroundUrl = useMemo(() => backgroundUrlOf(legends.replay), [legends.replay])
  const art = useMapArt(legends.replay, stage.art)
  const note = <LegendsNote state={legends.state} />
  const bodies = drawnBodiesOf(stage, legends)

  return (
    <StageViewContext.Provider value={{ bodies, camera }}>
      {/* outside the cropping window, so the deck can go under the stage on a phone */}
      <div className="relative">
        <div data-stage-window className={stageWindow}>
          {backgroundUrl ? <StageBackdrop imageUrl={backgroundUrl} /> : null}
          <div data-stage-picture className={pictureClass(props.isPlaying)} style={pictureStyle(stage.box, camera)}>
            <StillStage
              stage={stage}
              art={art}
              trails={props.trails ?? noTrails}
              shownSlots={props.shownSlots ?? noSlots}
              window={props.window ?? null}
            />
          </div>
          <div data-stage-marks className="absolute" style={markLayerStyle(stage.box, camera)}>
            <PlayEffects hits={stage.marks.hits} bodies={bodies} timeMs={timeMs} />
            {props.stageOverlay ?? <MomentRing moment={props.watched ?? null} bodies={bodies} timeMs={timeMs} />}
          </div>
          <KoMarkers kos={stage.marks.kos} box={stage.box} camera={camera} timeMs={timeMs} />
          <Players {...props} poses={poses} camera={camera} />
          {legends.state === 'loading' && legends.isDownloading ? <StageSpinner label="Loading legends" /> : null}
        </div>
        {props.deck ? props.deck(note) : <div className="absolute top-2 left-2">{note}</div>}
      </div>
    </StageViewContext.Provider>
  )
}

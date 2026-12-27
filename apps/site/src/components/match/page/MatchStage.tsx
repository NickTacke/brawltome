import type {
  OverlayFrame,
  ReplayClip,
  ReplaySkip,
  ReplayViewerHandle,
  ReplayViewerProps,
} from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { CSSProperties, ReactElement, Ref } from 'react'
import { memo, useCallback, useMemo } from 'react'
import { soundLibraryUrl } from '../../site-art'
import type { Store, TimeStore } from '../viewer/time-store'
import type { ViewerClock } from '../viewer/use-viewer-review'
import { timeOfStep } from '../viewer/use-viewer-review'
import { viewerTheme } from '../viewer/viewer-theme'
import type { MomentDrive } from './moments/use-moment-drive'
import { drawLive } from './replay/live-drawing'
import type { MatchReplay } from './replay/match-replay'
import { useLatest } from './use-latest'

// the clock moves every frame, and what follows it reads the time store, so the viewer isn't drawn again for it
const Viewer = memo(ReplayViewer)

const gameShape = 16 / 9
// the stage runs to its column's edges, so it has no corners of its own, and lies on the page's ground
const stageTheme = { ...viewerTheme, '--btv-radius': '0', '--btv-background': 'var(--ground)' } as CSSProperties
// the map and the kind of match stand in the header right over the stage
const stageLook = '[&_.btv-lineup-about]:hidden!'

type MatchStageProps = {
  ref: Ref<ReplayViewerHandle>
  answer: ReplayViewerProps['replay']
  playerColors: ReplayViewerProps['playerColors']
  clock: ViewerClock | null
  replay: MatchReplay | null
  drive: MomentDrive
  time: TimeStore
  // the clip being picked in the viewer's save menu
  clip: Store<ReplayClip | null>
  // its previous and next buttons
  skip: ReplaySkip
  // keep it the same between renders
  replayFile: ReplayViewerProps['replayFile']
  // so does this
  momentLink: ReplayViewerProps['momentLink']
  onArtStateChange: ReplayViewerProps['onArtStateChange']
  onRetry: ReplayViewerProps['onRetry']
  // what is drawn over the match was switched on or off. keep it the same between renders
  onLooksChange: () => void
  // the seek line. keep it the same between renders
  timeline: ReactElement
}

// as in the game's own replays, on top of the viewer's damage and stocks
const gameOverlays = { names: true, knockouts: true, shake: true, sidekicks: true }

// the moves, damage and knockback the page draws over the match. off until someone wants them
const liveSwitchLabel = 'Moves and knockback'

// the replay with the match's hits and KOs drawn over it
export function MatchStage({
  ref,
  answer,
  playerColors,
  clock,
  replay,
  drive,
  time,
  clip,
  skip,
  replayFile,
  momentLink,
  onArtStateChange,
  onRetry,
  onLooksChange,
  timeline,
}: MatchStageProps) {
  // the viewer keeps one set of callbacks, so the page drawing again never draws it again
  const driveRef = useLatest(drive)

  const followStep = useCallback(
    (step: number) => {
      if (clock) {
        time.set(timeOfStep(clock, step))
        driveRef.current.onStep(step)
      }
    },
    [clock, time, driveRef],
  )

  const onPlayingChange = useCallback((isPlaying: boolean) => driveRef.current.onPlaying(isPlaying), [driveRef])
  const onSeek = useCallback(() => driveRef.current.onSeek(), [driveRef])

  const drawOverlay = useMemo(
    () => (replay ? (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => drawLive(ctx, frame, replay) : undefined),
    [replay],
  )

  const liveSwitch = useMemo(() => ({ label: liveSwitchLabel, onChange: onLooksChange }), [onLooksChange])

  return (
    <Viewer
      ref={ref}
      replay={answer}
      playerColors={playerColors}
      aspectRatio={gameShape}
      track={timeline}
      defaultOverlays={gameOverlays}
      drawOverlay={drawOverlay}
      overlaySwitch={liveSwitch}
      onOverlaysChange={onLooksChange}
      onStepChange={followStep}
      onArtStateChange={onArtStateChange}
      onRetry={onRetry}
      onPlayingChange={onPlayingChange}
      onSeek={onSeek}
      onClipChange={clip.set}
      skip={skip}
      replayFile={replayFile}
      momentLink={momentLink}
      soundLibraryUrl={soundLibraryUrl}
      className={stageLook}
      style={stageTheme}
    />
  )
}

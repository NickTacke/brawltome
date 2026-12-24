import type { OverlayFrame, ReplayClip, ReplayViewerHandle, ReplayViewerProps } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { memo, useCallback, useMemo } from 'react'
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
const stageTheme = { ...viewerTheme, '--btv-radius': '0', '--btv-background': 'transparent' } as CSSProperties
// the timeline shows a picture over itself, which the viewer's own scrolling would cut off in fullscreen
const pageInFullscreen = '[&:fullscreen_.btv-page]:max-h-none! [&:fullscreen_.btv-page]:overflow-visible!'
// the map and the kind of match stand in the header right over the stage
const stageLook = `${pageInFullscreen} [&_.btv-lineup-about]:hidden!`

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
  // keep it the same between renders
  replayFile: ReplayViewerProps['replayFile']
  onArtStateChange: ReplayViewerProps['onArtStateChange']
  onRetry: ReplayViewerProps['onRetry']
  // the seek line. keep it the same between renders
  children: ReactNode
}

// as in the game's own replays, on top of the viewer's damage and stocks
const gameOverlays = { names: true, knockouts: true, shake: true, sidekicks: true }

// the moves, damage and knockback the page draws over the match. off until someone wants them
const liveSwitch = { label: 'Moves and knockback' }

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
  replayFile,
  onArtStateChange,
  onRetry,
  children,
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

  return (
    <Viewer
      ref={ref}
      replay={answer}
      playerColors={playerColors}
      aspectRatio={gameShape}
      track={false}
      defaultOverlays={gameOverlays}
      drawOverlay={drawOverlay}
      overlaySwitch={liveSwitch}
      onStepChange={followStep}
      onArtStateChange={onArtStateChange}
      onRetry={onRetry}
      onPlayingChange={onPlayingChange}
      onSeek={onSeek}
      onClipChange={clip.set}
      replayFile={replayFile}
      className={stageLook}
      style={stageTheme}
    >
      {children}
    </Viewer>
  )
}

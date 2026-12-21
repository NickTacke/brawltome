import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { OverlayFrame, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { CSSProperties } from 'react'
import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { useMatchArt } from '../stage/use-match-art'
import { createTimeStore } from '../viewer/time-store'
import { useReplayAnswer } from '../viewer/use-replay-answer'
import { timeOfStep } from '../viewer/use-viewer-review'
import { viewerTheme } from '../viewer/viewer-theme'
import { ClipMarksContext } from './clips/clip-marks'
import { MiniPlayer } from './clips/MiniPlayer'
import { useClipPlayback } from './clips/use-clip-playback'
import { WayBackButton } from './clips/WayBackButton'
import { MatchHeader } from './header/MatchHeader'
import { readMatchStory } from './match-story'
import { MomentsPanel } from './moments/MomentsPanel'
import { useMomentDrive } from './moments/use-moment-drive'
import { useStepKeys } from './moments/use-step-keys'
import { drawLive } from './replay/live-drawing'
import { readMatchReplay } from './replay/match-replay'
import { StillsContext } from './replay/stills'
import { MatchStats } from './stats/MatchStats'
import { MatchTimeline } from './timeline/MatchTimeline'
import { useIsWide } from './use-is-wide'
import { useLatest } from './use-latest'

// the clock moves every frame, and what follows it reads the time store, so the viewer isn't drawn again for it
const Viewer = memo(ReplayViewer)

// out of the site's content column to the window's edges, beside the rail
const fullBleed =
  'relative -mt-7 -mb-10 ml-[calc(50%-50vw)] w-screen md:-mt-10 md:ml-[calc(50%-(100vw-3.5625rem)/2)] md:w-[calc(100vw-3.5625rem)]'

// the stage is as wide as it can be with its controls and timeline still on the first screen, and the openings take
// the rest, up to what a list can use
const heroColumns =
  'mx-auto lg:grid lg:max-w-[calc((100dvh-12.5rem)*16/9+36rem)] lg:grid-cols-[minmax(0,calc((100dvh-12.5rem)*16/9))_minmax(21rem,1fr)] xl:grid-cols-[minmax(0,calc((100dvh-12.5rem)*16/9))_minmax(24rem,1fr)] max-lg:pt-4'

const gameShape = 16 / 9
// the stage runs to its column's edges, so it has no corners of its own
const stageTheme = { ...viewerTheme, '--btv-radius': '0' } as CSSProperties
// the timeline shows a picture over itself, which the viewer's own scrolling would cut off in fullscreen
const stageLook = '[&:fullscreen_.btv-page]:max-h-none! [&:fullscreen_.btv-page]:overflow-visible!'

type ReplayPageProps = { match: MatchDetailContract; insights: MatchInsights }

// the match page round its replay: the stage first, with who played over it, their stocks as its timeline
// and every opening beside it. what the match says about each player follows below
export function ReplayPage({ match, insights }: ReplayPageProps) {
  const art = useMatchArt(match.id, match.art)
  const { answer, clock, readTimeline, playerColors } = useReplayAnswer(match, insights, art)
  const story = useMemo(() => readMatchStory(insights), [insights])

  const replay = useMemo(
    () => readMatchReplay(insights, story, clock, readTimeline),
    [insights, story, clock, readTimeline],
  )

  // state, not a ref, so the pictures are drawn once the replay is there to draw them
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const canDraw = answer?.state !== 'failed'
  const stills = useMemo(() => ({ viewer, canDraw }), [viewer, canDraw])
  const [time] = useState(createTimeStore)
  const stageRef = useRef<HTMLDivElement>(null)
  const drive = useMomentDrive({ viewer, clock, moments: story.moments })
  const { isSeen, wayBack, mini } = useClipPlayback({ stageRef, viewer, playClip: drive.playClip })
  const isWide = useIsWide()

  useStepKeys(drive, isSeen)

  // the viewer keeps one set of callbacks, so the page drawing again never draws it again
  const driveRef = useLatest(drive)

  const followStep = useCallback(
    (step: number) => {
      if (clock) {
        time.set(timeOfStep(clock, step))
        driveRef.current.onTime(time.get())
      }
    },
    [clock, time, driveRef],
  )

  const onPlayingChange = useCallback((isPlaying: boolean) => driveRef.current.onPlaying(isPlaying), [driveRef])
  const onSeek = useCallback(() => driveRef.current.onSeek(), [driveRef])
  const seekTo = useCallback((timeMs: number) => driveRef.current.seekTo(timeMs), [driveRef])

  const drawOverlay = useMemo(
    () => (replay ? (ctx: CanvasRenderingContext2D, frame: OverlayFrame) => drawLive(ctx, frame, replay) : undefined),
    [replay],
  )

  const timeline = useMemo(
    () => <MatchTimeline insights={insights} story={story} replay={replay} time={time} onSeek={seekTo} />,
    [insights, story, replay, time, seekTo],
  )

  return (
    <StillsContext value={stills}>
      <ClipMarksContext value={replay && canDraw ? mini.marks : null}>
        <div className={fullBleed}>
          <div className={heroColumns}>
            <div className="min-w-0">
              <MatchHeader
                match={match}
                insights={insights}
                story={story}
                wayBack={
                  wayBack.title === null ? null : <WayBackButton title={wayBack.title} onPress={wayBack.goBack} />
                }
              />
              <div ref={stageRef}>
                <Viewer
                  ref={setViewer}
                  replay={answer}
                  playerColors={playerColors}
                  aspectRatio={gameShape}
                  track={false}
                  drawOverlay={drawOverlay}
                  onStepChange={followStep}
                  onPlayingChange={onPlayingChange}
                  onSeek={onSeek}
                  className={stageLook}
                  style={stageTheme}
                >
                  {timeline}
                </Viewer>
              </div>
            </div>
            {/* the list is as tall as the replay beside it, however many openings it holds */}
            <aside className="relative min-w-0 border-line/50 bg-rail lg:border-x">
              <div className="flex flex-col lg:absolute lg:inset-0">
                <MomentsPanel story={story} replay={replay} drive={drive} time={time} isStrip={!isWide} />
              </div>
            </aside>
          </div>
          <MatchStats insights={insights} story={story} />
        </div>
        {viewer ? <MiniPlayer shown={mini.shown} story={story} replay={replay} onClip={mini.onClip} /> : null}
      </ClipMarksContext>
    </StillsContext>
  )
}

import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { CSSProperties } from 'react'
import { memo, useCallback, useMemo, useState } from 'react'
import { useMatchArt } from '../stage/use-match-art'
import { createTimeStore } from '../viewer/time-store'
import { useReplayAnswer } from '../viewer/use-replay-answer'
import { stepOfTime, timeOfStep } from '../viewer/use-viewer-review'
import { viewerTheme } from '../viewer/viewer-theme'
import { MatchHeader } from './header/MatchHeader'
import { readMatchStory } from './match-story'
import { readMatchReplay } from './replay/match-replay'
import { StillsContext } from './replay/stills'
import { MatchTimeline } from './timeline/MatchTimeline'

// the clock moves every frame, and what follows it reads the time store, so the viewer isn't drawn again for it
const Viewer = memo(ReplayViewer)

// out of the site's content column to the window's edges, beside the rail
const fullBleed =
  'relative -mt-7 -mb-10 ml-[calc(50%-50vw)] w-screen md:-mt-10 md:ml-[calc(50%-(100vw-3.5625rem)/2)] md:w-[calc(100vw-3.5625rem)]'

// the stage is as wide as it can be with its controls and timeline still on the first screen
const heroWidth = 'mx-auto lg:max-w-[calc((100dvh-12.5rem)*16/9)] max-lg:pt-4'

const gameShape = 16 / 9
// the stage runs to its column's edges, so it has no corners of its own
const stageTheme = { ...viewerTheme, '--btv-radius': '0' } as CSSProperties
// the timeline shows a picture over itself, which the viewer's own scrolling would cut off in fullscreen
const stageLook = '[&:fullscreen_.btv-page]:max-h-none! [&:fullscreen_.btv-page]:overflow-visible!'

type ReplayPageProps = { match: MatchDetailContract; insights: MatchInsights }

// the match page round its replay: the stage first, with who played over it and their stocks as its timeline
export function ReplayPage({ match, insights }: ReplayPageProps) {
  const art = useMatchArt(match.id, match.art)
  const { answer, clock, readTimeline, playerColors } = useReplayAnswer(match, insights, art)
  const story = useMemo(() => readMatchStory(insights), [insights])
  const replay = useMemo(() => readMatchReplay(clock, readTimeline), [clock, readTimeline])
  // state, not a ref, so the pictures are drawn once the replay is there to draw them
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const [isArtMissing, setArtMissing] = useState(false)
  const canDraw = answer?.state !== 'failed' && !isArtMissing
  const stills = useMemo(() => ({ viewer, canDraw }), [viewer, canDraw])
  const [time] = useState(createTimeStore)

  const followStep = useCallback(
    (step: number) => {
      if (replay) {
        time.set(timeOfStep(replay.source, step))
      }
    },
    [replay, time],
  )

  const followArt = useCallback((state: 'loading' | 'ready' | 'failed') => setArtMissing(state === 'failed'), [])

  const seekTo = useCallback(
    (timeMs: number) => {
      if (replay) {
        viewer?.seek(stepOfTime(replay.source, timeMs))
      }
    },
    [replay, viewer],
  )

  const timeline = useMemo(
    () => <MatchTimeline insights={insights} story={story} replay={replay} time={time} onSeek={seekTo} />,
    [insights, story, replay, time, seekTo],
  )

  return (
    <StillsContext value={stills}>
      <div className={fullBleed}>
        <div className={heroWidth}>
          <MatchHeader match={match} insights={insights} story={story} />
          <Viewer
            ref={setViewer}
            replay={answer}
            playerColors={playerColors}
            aspectRatio={gameShape}
            track={false}
            onStepChange={followStep}
            onArtStateChange={followArt}
            className={stageLook}
            style={stageTheme}
          >
            {timeline}
          </Viewer>
        </div>
      </div>
    </StillsContext>
  )
}

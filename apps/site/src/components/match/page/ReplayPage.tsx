import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayClip, ReplayViewerHandle, ReplayViewerProps } from '@brawltome/replay-viewer'
import { useCallback, useMemo, useRef, useState } from 'react'
import { momentAddress } from '../link/moment-address'
import { ReliabilityNote } from '../ReliabilityNote'
import { useMatchArt } from '../stage/use-match-art'
import type { Store } from '../viewer/time-store'
import { createStore, createTimeStore } from '../viewer/time-store'
import { useReplayAnswer } from '../viewer/use-replay-answer'
import { isPlayable } from '../viewer/viewer-answer'
import { ClipMarksContext } from './clips/clip-marks'
import { useClipPlayback } from './clips/use-clip-playback'
import { PointedContext } from './clips/use-pointing'
import { WayBack } from './clips/WayBack'
import { MatchHeader } from './header/MatchHeader'
import { PanelTabs } from './improve/PanelTabs'
import { RejectedBar } from './improve/RejectedBar'
import { ReviewPanel } from './improve/ReviewPanel'
import { panelStepOf, rejectedPanelStepOf, runOfOpening, runOfReview, runOfSet } from './improve/read-step-run'
import { StageCall } from './improve/StageCall'
import { StepBar } from './improve/StepBar'
import { useIsPointerResting } from './improve/use-is-pointer-resting'
import { useReview } from './improve/use-review'
import { WaySwitch } from './improve/WaySwitch'
import { useControlsPlace, useWay } from './improve/ways'
import { MatchStage } from './MatchStage'
import { readMatchStory } from './match-story'
import type { ReplayPlay } from './moments/MomentsPanel'
import { MomentsPanel } from './moments/MomentsPanel'
import { useMomentDrive } from './moments/use-moment-drive'
import { useSkip } from './moments/use-skip'
import { useStepKeys } from './moments/use-step-keys'
import { readMatchReplay } from './replay/match-replay'
import type { ArtState } from './replay/stills'
import { StillsContext } from './replay/stills'
import { readTeamHits } from './replay/team-hits'
import { foundIn } from './search/search-option'
import { MatchStats } from './stats/MatchStats'
import { pageSides } from './stats/page-sides'
import { MatchTimeline } from './timeline/MatchTimeline'
import { useIsWide } from './use-is-wide'
import { useLatest } from './use-latest'

// out of the site's content column to the window's edges, beside the rail
const fullBleed =
  'relative -mt-7 -mb-10 ml-[calc(50%-50vw)] w-screen md:-mt-10 md:ml-[calc(50%-(100vw-3.5625rem)/2)] md:w-[calc(100vw-3.5625rem)]'

// the stage is as wide as it can be with its controls and timeline still on the first screen, and the openings take
// the rest, up to what a list can use
const heroColumns =
  'mx-auto lg:grid lg:max-w-[calc((100dvh-8rem)*16/9+36rem)] lg:grid-cols-[minmax(0,calc((100dvh-8rem)*16/9))_minmax(21rem,1fr)] xl:grid-cols-[minmax(0,calc((100dvh-8rem)*16/9))_minmax(24rem,1fr)] max-lg:pt-4 sideways:pt-0'

// on a narrow page the header's parts stand over and under the replay. a phone held sideways is too low for that: the
// stage is as high as the screen lets it be with its controls, and the header stands in the room beside it. svh, as the
// stage would grow under the finger when the browser's bars go
const stageColumn =
  'min-w-0 max-lg:grid max-lg:grid-cols-[minmax(0,auto)_1fr] sideways:grid-cols-[minmax(0,calc((100svh-48px)*16/9))_minmax(10rem,1fr)] sideways:grid-rows-[auto_auto_1fr_auto]'

// the replay and what goes with it lie on a slightly darker ground than the page, so what the match says begins where it ends
const theatre = 'border-b border-line bg-(--ground) [--ground:color-mix(in_oklab,var(--color-ink)_92%,black)]'

function playOf(canPlay: boolean, hasFailed: boolean): ReplayPlay {
  if (canPlay) {
    return 'live'
  }

  return hasFailed ? 'none' : 'coming'
}

function replayFileOf({ id, replay }: MatchDetailContract): ReplayViewerProps['replayFile'] {
  return replay.available ? { href: `/match/${id}/replay`, fileName: replay.fileName } : undefined
}

type ReplayPageProps = {
  match: MatchDetailContract
  insights: MatchInsights
  // the moment the replay waits at when the page opens, null for the start of the match
  openAtMs?: number | null
}

// the match page round its replay: the stage first, with who played over it, the KOs on its seek line and
// every opening beside it. what the match says about each player follows below
export function ReplayPage({ match, insights, openAtMs = null }: ReplayPageProps) {
  const art = useMatchArt(match.id, match.art)
  const { answer, clock, readTimeline, playerColors, retryTimeline } = useReplayAnswer(match, insights, art)
  const teamHits = useMemo(() => (clock ? readTeamHits(clock) : []), [clock])
  const story = useMemo(() => readMatchStory(insights, teamHits), [insights, teamHits])

  const replay = useMemo(
    () => readMatchReplay({ insights, story, teamHits, source: clock, timeline: readTimeline }),
    [insights, story, teamHits, clock, readTimeline],
  )

  // state, not a ref, so the pictures are drawn once the replay is there to draw them
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const [artState, setArtState] = useState<ArtState>('loading')
  // a match plays, and has its pictures drawn, from its timeline on; its own art takes over when it comes
  const canPlay = isPlayable(answer)
  // a download that can be tried again keeps the room of what it brings, so the page stays where it is meanwhile
  const mayCome = answer.state !== 'failed' || retryTimeline !== undefined
  const canDraw = canPlay || mayCome
  const play = playOf(canPlay, !mayCome)
  const replayFile = useMemo(() => replayFileOf(match), [match])
  const [looksChanged, setLooksChanged] = useState(0)
  const onLooksChange = useCallback(() => setLooksChanged((count) => count + 1), [])

  const stills = useMemo(() => ({ viewer, canDraw, artState, looksChanged }), [viewer, canDraw, artState, looksChanged])

  const [time] = useState(createTimeStore)
  const [clip] = useState((): Store<ReplayClip | null> => createStore<ReplayClip | null>(null))
  const stageRef = useRef<HTMLDivElement>(null)
  const drive = useMomentDrive({ viewer, clock, moments: story.moments, picked: clip, openAtMs })
  const { isSeen, wayBack, pointing } = useClipPlayback({ stageRef, viewer, playClip: drive.playClip })
  const isWide = useIsWide()
  const momentLink = useCallback((timeMs: number) => momentAddress(location.origin, match.id, timeMs), [match.id])

  const searchRef = useRef<(() => void) | null>(null)

  const way = useWay()
  const [place, setPlace] = useControlsPlace()
  const [tab, setTab] = useState<'openings' | 'review'>('openings')
  const review = useReview({ insights, story, goTo: drive.goTo })
  const isPointerResting = useIsPointerResting(stageRef)
  const hasReview = way === '1' || way === '4'
  const hasSteps = way !== 'now'
  const isReview = hasReview && tab === 'review' && wayBack.title === null

  const pickTab = (next: 'openings' | 'review') => {
    setTab(next)
    wayBack.forget()
  }

  // back at the mark, nothing is watched any more
  const goBackToMark = () => {
    wayBack.goBack()
    drive.close()
  }

  // the clips of a mark that was pressed come before the review, which waits where it was
  const set = wayBack.title === null ? null : { ...wayBack, title: wayBack.title, goBack: goBackToMark }
  const reviewRun = isReview ? runOfReview(review) : null
  const listRun = isReview ? reviewRun : runOfOpening(story.moments, drive)
  const run = set ? runOfSet(set, story.moments) : listRun
  const stepsOfSet = set && set.count > 1 ? { step: set.step, hasPrevious: true, hasNext: true } : null

  const stepsOfReview = isReview
    ? { step: review.step, hasPrevious: (review.index ?? 0) > 0, hasNext: (review.index ?? -1) < review.count - 1 }
    : null

  const steps = stepsOfSet ?? stepsOfReview
  const skip = useSkip(time, story.moments, drive, steps)

  // the keys go through the clips of the mark that was pressed, or through the review, or else through the list
  const keys = {
    step: steps?.step ?? drive.step,
    replay: run?.again ?? drive.replay,
    togglePlay: drive.togglePlay,
    search: () => searchRef.current?.(),
  }

  useStepKeys(keys, isSeen)

  // the seek line stays the same between renders, so the viewer isn't drawn again with the page
  const driveRef = useLatest(drive)
  const seekTo = useCallback((timeMs: number) => driveRef.current.seekTo(timeMs), [driveRef])

  const clipStartMs = useCallback(() => driveRef.current.clipStartMs(), [driveRef])

  const found = useMemo(() => foundIn(story.moments, drive.picks), [story, drive.picks])

  const timeline = useMemo(
    () => (
      <MatchTimeline
        story={story}
        replay={replay}
        time={time}
        picked={clip}
        clipStartMs={clipStartMs}
        found={found}
        onSeek={canPlay ? seekTo : null}
      />
    ),
    [story, replay, time, clip, clipStartMs, found, seekTo, canPlay],
  )

  return (
    <StillsContext value={stills}>
      <ClipMarksContext value={replay && canPlay ? pointing.marks : null}>
        <PointedContext value={pointing.shown}>
          <div className={fullBleed}>
            <div className={theatre}>
              <div className={heroColumns}>
                <div className={stageColumn}>
                  <MatchHeader
                    match={match}
                    insights={insights}
                    story={story}
                    // the viewer has it in its save menu, but only with a match to play
                    replayFile={answer.state === 'failed' && !canPlay ? replayFile : undefined}
                  />
                  <div
                    ref={stageRef}
                    className="group/stage relative min-w-0 max-lg:col-span-2 max-lg:row-start-2 sideways:col-span-1 sideways:row-span-4 sideways:row-start-1"
                  >
                    <MatchStage
                      ref={setViewer}
                      answer={answer}
                      playerColors={playerColors}
                      clock={clock}
                      replay={replay}
                      drive={drive}
                      time={time}
                      clip={clip}
                      skip={skip}
                      replayFile={replayFile}
                      momentLink={momentLink}
                      onArtStateChange={setArtState}
                      onRetry={retryTimeline}
                      onLooksChange={onLooksChange}
                      timeline={timeline}
                    />
                    {set && !hasSteps ? <WayBack {...set} /> : null}
                    {hasSteps && place === 'call' && run ? (
                      <StageCall
                        run={run}
                        players={story.players}
                        time={time}
                        isOnTheWay={drive.target !== null}
                        isHalted={!drive.isRunning}
                        onPlay={drive.togglePlay}
                      />
                    ) : null}
                    {hasSteps && place !== 'call' ? (
                      <RejectedBar
                        place={place}
                        isAway={drive.isRunning && isPointerResting}
                        review={review}
                        isReview={isReview}
                        set={set}
                      />
                    ) : null}
                  </div>
                </div>
                {/* the list is as tall as the replay beside it, however many openings it holds */}
                <aside className="relative min-w-0 border-line/50 lg:border-x">
                  <div className="flex flex-col lg:absolute lg:inset-0">
                    {hasReview ? <PanelTabs tab={isReview ? 'review' : 'openings'} onPick={pickTab} /> : null}
                    {isReview && review.picked ? (
                      <ReviewPanel
                        story={story}
                        replay={replay}
                        players={review.players}
                        picked={review.picked}
                        onPick={review.pick}
                        groups={review.groups}
                        current={review.current}
                        advance={place === 'call' ? panelStepOf(review, reviewRun) : rejectedPanelStepOf(review)}
                        onPlay={canPlay ? review.play : null}
                      />
                    ) : (
                      <MomentsPanel
                        story={story}
                        replay={replay}
                        drive={drive}
                        time={time}
                        isStrip={!isWide}
                        play={play}
                        searchRef={searchRef}
                      />
                    )}
                    {hasSteps ? (
                      <StepBar
                        run={run}
                        start={
                          isReview && canPlay && review.count > 0 ? { count: review.count, go: review.start } : null
                        }
                        players={story.players}
                        time={time}
                        isOnTheWay={drive.target !== null}
                        isHalted={!drive.isRunning}
                        onPlay={drive.togglePlay}
                      />
                    ) : null}
                  </div>
                </aside>
              </div>
            </div>
            <div className={`pb-3 empty:hidden ${pageSides}`}>
              <ReliabilityNote match={match} insights={insights} />
            </div>
            {review.picked ? (
              <MatchStats
                players={review.players}
                picked={review.picked}
                onPick={review.pick}
                story={story}
                replay={replay}
                way={way}
              />
            ) : null}
            {hasSteps ? <WaySwitch place={place} onPlace={setPlace} /> : null}
          </div>
        </PointedContext>
      </ClipMarksContext>
    </StillsContext>
  )
}

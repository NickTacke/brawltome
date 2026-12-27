import type { MatchDetailContract, MatchInsights, Moment } from '@brawltome/contracts'
import type { ReplayAnswer, ReplayMarker, ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { ReactNode, Ref } from 'react'
import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { soundLibraryUrl } from '../../site-art'
import { PickedLead } from '../lead/PickedLead'
import { slotColour } from '../match-styles'
import { lanePlayersOf } from '../review/lane-players'
import { classLabels } from '../review/moment-class'
import { ReplaySection } from '../review/ReplaySection'
import { ReviewTools } from '../review/ReviewTools'
import { reviewMarksOf } from './review-marks'
import type { TimeStore } from './time-store'
import { createTimeStore, useStoreValue } from './time-store'
import { useReplayAnswer } from './use-replay-answer'
import { useReviewKeys } from './use-review-keys'
import type { ViewerClock, ViewerReviewMode } from './use-viewer-review'
import { stepOfTime, timeOfStep, useViewerReview } from './use-viewer-review'
import { useViewerWatch } from './use-viewer-watch'
import { ViewerPanel } from './ViewerPanel'
import { viewerTheme } from './viewer-theme'

const besideStage = 'shrink-0 @max-[40rem]:hidden'
const underStage = '@[40rem]:hidden'

// the clock moves every frame and the lead follows it, which must not draw the viewer again
const Viewer = memo(ReplayViewer)

const noCameraChange = () => undefined

type ViewerReplayProps = {
  match: MatchDetailContract
  insights: MatchInsights
  // polled by the page while the match is drawn, so the replay starts without a reload
  art: MatchDetailContract['art']
  selectedSlot: number
}

function markersOf(stops: Moment[], clock: ViewerClock | null): ReplayMarker[] {
  if (!clock) {
    return []
  }

  return stops.map((moment) => ({
    id: moment.key,
    step: stepOfTime(clock, moment.timeMs),
    color: slotColour(moment.victim),
    label: classLabels[moment.class],
  }))
}

export function ViewerReplay({ match, insights, art, selectedSlot }: ViewerReplayProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  // state, not a ref, so a watch asked for before the replay is ready plays once it is
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const [time] = useState(createTimeStore)
  const { answer, clock, readTimeline, playerColors, retryTimeline } = useReplayAnswer(match, insights, art)
  const review = useViewerReview({ insights, selectedSlot, viewer, clock })
  const lanes = useMemo(() => lanePlayersOf(insights), [insights])

  const seekByHand = (timeMs: number) => {
    viewer?.seekTime(timeMs)
    review.release(timeMs)
  }

  // play first, so the seek after it settles which stop a review heads for
  const playFrom = viewer
    ? (timeMs: number) => {
        viewer.play()
        seekByHand(timeMs)
      }
    : null

  useViewerWatch(frameRef, playFrom)
  useReviewKeys(frameRef, review)

  const panel = (
    <ViewerPanel
      insights={insights}
      timeline={readTimeline}
      selectedSlot={selectedSlot}
      time={time}
      review={review}
      lanes={lanes}
      onSeek={seekByHand}
    />
  )

  const stage = (
    <div ref={frameRef}>
      <ViewerStage
        ref={setViewer}
        answer={answer}
        onRetry={retryTimeline}
        playerColors={playerColors}
        insights={insights}
        clock={clock}
        time={time}
        review={review}
      >
        {panel}
      </ViewerStage>
    </div>
  )

  const lead = (isUpright: boolean) => (
    <div className="contents" onFocus={() => handKeysToReplay(frameRef.current)}>
      <FollowingLead
        time={time}
        insights={insights}
        selectedSlot={selectedSlot}
        onSeek={seekByHand}
        isUpright={isUpright}
      />
    </div>
  )

  return (
    <ReplaySection tools={<ViewerTools review={review} />}>
      <StageBesideLead stage={stage} lead={lead} />
    </ReplaySection>
  )
}

type ViewerStageProps = {
  ref: Ref<ReplayViewerHandle>
  answer: ReplayAnswer | undefined
  onRetry: (() => void) | undefined
  playerColors: Record<number, string>
  insights: MatchInsights
  clock: ViewerClock | null
  time: TimeStore
  review: ViewerReviewMode
  children: ReactNode
}

function ViewerStage(props: ViewerStageProps) {
  const { ref, answer, onRetry, playerColors, insights, clock, time, review, children } = props
  const { release, stop, explained } = review
  const markers = useMemo(() => markersOf(review.stops, clock), [review.stops, clock])
  const drawOverlay = useMemo(() => reviewMarksOf(insights, stop, explained), [insights, stop, explained])

  const followStep = useCallback(
    (step: number) => (clock ? time.set(timeOfStep(clock, step)) : undefined),
    [clock, time],
  )

  return (
    <Viewer
      ref={ref}
      soundLibraryUrl={soundLibraryUrl}
      replay={answer}
      onRetry={onRetry}
      playerColors={playerColors}
      onStepChange={followStep}
      markers={markers}
      activeMarker={stop?.key}
      drawOverlay={drawOverlay}
      onMarkerSelect={review.pickMarker}
      onSeek={(step) => (clock ? release(timeOfStep(clock, step)) : undefined)}
      onPlayingChange={review.onPlaying}
      style={viewerTheme}
    >
      {children}
    </Viewer>
  )
}

function ViewerTools({ review }: { review: ViewerReviewMode }) {
  return (
    <ReviewTools
      isReview={review.isReview}
      onReview={review.switchMode}
      choices={review.choices}
      scope={review.scope}
      onScope={review.pickScope}
      cameraMode={null}
      onCameraMode={noCameraChange}
    />
  )
}

// the lead sits outside the viewer, which takes keys only with focus inside it or after a click on it. a press on the
// lead moves the replay and focuses the lead, which tab never reaches, so that focus is passed on to the replay
function handKeysToReplay(frame: HTMLElement | null) {
  frame?.querySelector<HTMLElement>('.btv-track')?.focus({ preventScroll: true })
}

type FollowingLeadProps = Omit<Parameters<typeof PickedLead>[0], 'timeMs'> & { time: TimeStore }

// reads the clock itself, so only the lead draws again each frame
function FollowingLead({ time, ...lead }: FollowingLeadProps) {
  const timeMs = useStoreValue(time)

  return <PickedLead {...lead} timeMs={timeMs} />
}

function StageBesideLead({ stage, lead }: { stage: ReactNode; lead: (isUpright: boolean) => ReactNode }) {
  return (
    <>
      <div className="flex gap-4">
        <div className="min-w-0 flex-1">{stage}</div>
        <div data-lead="upright" className={besideStage}>
          {lead(true)}
        </div>
      </div>
      <div data-lead="flat" className={underStage}>
        {lead(false)}
      </div>
    </>
  )
}

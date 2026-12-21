import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayViewerHandle } from '@brawltome/replay-viewer'
import { ReplayViewer } from '@brawltome/replay-viewer'
import type { ReactNode } from 'react'
import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { PickedLead } from '../lead/PickedLead'
import { slotColour } from '../match-styles'
import { ReplaySection } from '../review/ReplaySection'
import { useViewerTimeline } from './use-viewer-timeline'
import { useViewerWatch } from './use-viewer-watch'
import { viewerAnswerOf, viewerMatchOf } from './viewer-answer'
import { viewerTheme } from './viewer-theme'

const besideStage = 'shrink-0 @max-[40rem]:hidden'
const underStage = '@[40rem]:hidden'

// the clock moves every frame and the lead follows it, which must not draw the viewer again
const Viewer = memo(ReplayViewer)

type ViewerReplayProps = {
  match: MatchDetailContract
  insights: MatchInsights
  // polled by the page while the match is drawn, so the replay starts without a reload
  art: MatchDetailContract['art']
  selectedSlot: number
}

export function ViewerReplay({ match, insights, art, selectedSlot }: ViewerReplayProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  // state, not a ref, so a watch asked for before the replay is ready plays once it is
  const [viewer, setViewer] = useState<ReplayViewerHandle | null>(null)
  const timeline = useViewerTimeline(match.timelinePath)
  const [timeMs, setTimeMs] = useState(0)
  const matchInput = useMemo(() => viewerMatchOf(insights, match), [insights, match])

  const answer = useMemo(
    () => viewerAnswerOf(match.id, matchInput, timeline, art),
    [match.id, matchInput, timeline, art],
  )

  const playerColors = useMemo(
    () => Object.fromEntries(insights.summary.players.map((player) => [player.slot, slotColour(player.slot)])),
    [insights],
  )

  const clock = timeline.state === 'ready' ? timeline.timeline : null

  const followStep = useCallback(
    (step: number) => {
      if (clock) {
        setTimeMs((step - clock.startStep) * clock.stepMs)
      }
    },
    [clock],
  )

  const seekTime = useCallback((ms: number) => viewer?.seekTime(ms), [viewer])

  useViewerWatch(frameRef, viewer)

  const lead = (isUpright: boolean) => (
    <PickedLead
      insights={insights}
      selectedSlot={selectedSlot}
      timeMs={timeMs}
      onSeek={seekTime}
      isUpright={isUpright}
    />
  )

  const stage = (
    <div ref={frameRef}>
      <Viewer
        ref={setViewer}
        replay={answer}
        playerColors={playerColors}
        onStepChange={followStep}
        style={viewerTheme}
      />
    </div>
  )

  return (
    <ReplaySection tools={null}>
      <StageBesideLead stage={stage} lead={lead} />
    </ReplaySection>
  )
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

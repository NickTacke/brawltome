import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import { timelineFromReplay } from '@brawltome/replay-core'
import { useMemo } from 'react'
import { slotColour } from '../match-styles'
import { useViewerTimeline } from './use-viewer-timeline'
import { viewerAnswerOf, viewerMatchOf } from './viewer-answer'

// what the viewer is given, and the clock and timeline the page reads alongside it
export function useReplayAnswer(match: MatchDetailContract, insights: MatchInsights, art: MatchDetailContract['art']) {
  const { timeline, retry } = useViewerTimeline(match.timelinePath)
  const matchInput = useMemo(() => viewerMatchOf(insights, match), [insights, match])
  const replay = timeline.state === 'ready' ? timeline.timeline : null

  const answer = useMemo(
    () => viewerAnswerOf(match.id, matchInput, timeline, art),
    [match.id, matchInput, timeline, art],
  )

  const playerColors = useMemo(
    () => Object.fromEntries(insights.summary.players.map((player) => [player.slot, slotColour(player.slot)])),
    [insights],
  )

  // the lanes' readout reads each player's damage from it
  const readTimeline = useMemo(() => (replay ? timelineFromReplay(replay) : null), [replay])

  // only a download that failed can be tried again; a match without a timeline has none to get
  const retryTimeline = timeline.state === 'failed' ? retry : undefined

  return { answer, clock: replay, readTimeline, playerColors, retryTimeline }
}

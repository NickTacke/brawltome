import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayAnswer, ReplayMatchInput, ReplayTimelineInput } from '@brawltome/replay-viewer'

type Art = MatchDetailContract['art']

export type ViewerTimeline =
  | { state: 'loading' }
  | { state: 'ready'; timeline: ReplayTimelineInput }
  | { state: 'failed' }
  // the match was played somewhere bh-native records no timeline, such as a custom room
  | { state: 'none' }

type MatchKind = Pick<MatchDetailContract, 'queue' | 'isRanked' | 'hasTeams'>

// the lineup the viewer shows while the match is drawn, and names its players by
export function viewerMatchOf(insights: MatchInsights, kind: MatchKind): ReplayMatchInput {
  const { summary } = insights

  return {
    mapName: summary.mapName,
    queue: kind.queue,
    isRanked: kind.isRanked,
    hasTeams: kind.hasTeams,
    durationMs: summary.durationMs,
    players: summary.players.map((player) => ({
      slot: player.slot,
      side: player.side,
      name: player.name,
      legendDisplayName: player.legendName,
    })),
  }
}

// the answer the viewer plays, built from what the page already has; undefined while the timeline downloads, which
// the viewer shows as its loading frame
export function viewerAnswerOf(
  id: string,
  match: ReplayMatchInput,
  timeline: ViewerTimeline,
  art: Art,
): ReplayAnswer | undefined {
  if (timeline.state === 'none') {
    return { state: 'failed', id, reason: 'no-timeline', match }
  }

  if (timeline.state === 'failed') {
    return { state: 'failed', id, reason: 'parse-failed', match }
  }

  // a queued export with an earlier manifest already has art to show
  if (!art.manifestUrl || !art.baseUrl) {
    return artWaitOf(id, match, art)
  }

  if (timeline.state === 'loading') {
    return undefined
  }

  return {
    state: 'ready',
    id,
    match,
    timeline: timeline.timeline,
    art: { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl },
  }
}

function artWaitOf(id: string, match: ReplayMatchInput, art: Art): ReplayAnswer {
  if (art.state === 'queued') {
    return { state: 'drawing', id, match }
  }

  const reason = art.state === 'failed' ? 'art-failed' : 'no-art'

  return { state: 'failed', id, reason, match }
}

import type { MatchDetailContract, MatchInsights } from '@brawltome/contracts'
import type { ReplayAnswer, ReplayMatchInput, ReplayTimelineInput } from '@brawltome/replay-viewer'
import { legendAvatarUrl } from '../../guild/legend-avatar-url'
import { heldWeaponPictureUrls } from '../weapon-icon'

type Art = MatchDetailContract['art']

export type ViewerTimeline =
  | { state: 'loading' }
  | { state: 'ready'; timeline: ReplayTimelineInput }
  | { state: 'failed' }
  // the match has no timeline, or none any more
  | { state: 'none' }

type MatchKind = Pick<MatchDetailContract, 'queue' | 'isRanked' | 'hasTeams'> &
  Partial<Pick<MatchDetailContract, 'mapPictureUrl' | 'mapFileUrl'>>

// the art bucket keeps its map files one folder under its root, which the paths inside a map file start from
function mapOf(mapFileUrl: string | null | undefined): ReplayMatchInput['map'] {
  return mapFileUrl ? { url: mapFileUrl, baseUrl: new URL('..', mapFileUrl).href } : null
}

// who played where, with the pictures the viewer plays the match in until its art is drawn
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
      // the corner shows the legends as the rest of the page does, not each player's own head
      portraitUrl: legendAvatarUrl(player.legendKey, player.skinId),
      score: player.score,
    })),
    map: mapOf(kind.mapFileUrl),
    mapPictureUrl: kind.mapPictureUrl ?? null,
    weaponPictureUrls: heldWeaponPictureUrls,
  }
}

// the answer the viewer plays, built from what the page already has. a match with its timeline plays whatever the
// state of its art
export function viewerAnswerOf(id: string, match: ReplayMatchInput, timeline: ViewerTimeline, art: Art): ReplayAnswer {
  if (timeline.state === 'none') {
    return withoutTimeline(id, match, art)
  }

  if (timeline.state === 'failed') {
    return { state: 'failed', id, reason: 'parse-failed', match }
  }

  if (timeline.state === 'loading') {
    return { state: 'parsing', id, match }
  }

  // a queued export with an earlier manifest already has art to show
  if (art.manifestUrl && art.baseUrl) {
    const shown = { manifestUrl: art.manifestUrl, baseUrl: art.baseUrl }

    return { state: 'ready', id, match, timeline: timeline.timeline, art: shown }
  }

  if (art.state === 'queued') {
    return { state: 'drawing', id, match, timeline: timeline.timeline }
  }

  const reason = art.state === 'failed' ? 'art-failed' : 'no-art'

  return { state: 'failed', id, reason, match, timeline: timeline.timeline }
}

// a custom room has none until its file is read by a parser that records them. any other match had one, which was
// deleted after nobody opened it for a while
function withoutTimeline(id: string, match: ReplayMatchInput, art: Art): ReplayAnswer {
  // art is only waited for where there is a timeline to draw, so its file is being read again
  if (art.state === 'queued') {
    return { state: 'parsing', id, match }
  }

  return { state: 'failed', id, reason: match.queue === 'custom' ? 'no-timeline' : 'expired', match }
}

// whether the viewer has a match to play and to draw pictures of
export function isPlayable(answer: ReplayAnswer): boolean {
  return 'timeline' in answer && answer.timeline !== undefined
}

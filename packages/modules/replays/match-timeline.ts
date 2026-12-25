import { REPLAY_TIMELINE_TRIM } from './domain/keys'
import { findShownMatchRow } from './match-row'
import type { ReplaysDeps } from './model'
import { readTrimmedTimeline } from './replay-timeline'

// a site match's full timeline in the replay api's shape, which the match page plays back in the replay viewer. it is
// the one the replay api serves for the same file, so both share the copy kept per build

// the trim is in the address with the build, so the site caches the answer for good and a new trim gets a new address
export function matchTimelinePathOf(match: { id: string; build: string }): string {
  return `/match/${match.id}/timeline/${encodeURIComponent(match.build)}/${REPLAY_TIMELINE_TRIM}`
}

// null when the match has no timeline, wasn't parsed with that build, or the trim isn't the current one
export async function readMatchTimeline(
  deps: Pick<ReplaysDeps, 'database' | 'objectStore' | 'logger'>,
  matchId: string,
  wanted: { build: string; trim: number },
): Promise<Uint8Array | null> {
  if (wanted.trim !== REPLAY_TIMELINE_TRIM) {
    return null
  }

  const match = await findShownMatchRow(deps.database.sql, matchId)

  if (!match?.timelineKey || !match.hasTimeline || match.build !== wanted.build) {
    return null
  }

  return readTrimmedTimeline(deps, { digest: match.digest, build: match.build, lineKey: match.timelineKey })
}

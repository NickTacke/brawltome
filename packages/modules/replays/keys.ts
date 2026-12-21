import { createHash } from 'node:crypto'

// sha256:<hex> becomes replays/<hex>.replay
export function replayKey(digest: string): string {
  return `replays/${digest.replace(/^sha256:/, '')}.replay`
}

// one line per parse attempt, named by its lease: a re-parse never overwrites the line still in use, and an attempt
// that lost its lease only deletes its own. it is written before the attempt knows whether the line becomes a match's
// timeline or an extract, so the name fits both
export function lineKey(digest: string, build: string, leaseToken: string): string {
  return `lines/${digest.replace(/^sha256:/, '')}/${build}-${leaseToken}.json.gz`
}

// one per export attempt, named by its lease, so an attempt that lost its lease never overwrites the manifest in use
export function manifestKey(matchId: string, build: string, leaseToken: string): string {
  return `matches/${matchId}/${build}-${leaseToken}/manifest.json`
}

// a new version or a layout that appears later gives a new key, so stale insights are never read again
export function insightsKey(matchId: string, build: string, version: number, layoutPath: string | null): string {
  const layoutName = layoutPath ? createHash('sha1').update(layoutPath).digest('hex').slice(0, 8) : 'none'

  return `insights/${matchId}/${build}/${version}-${layoutName}.json.gz`
}

// a new trim version gives a new key, so a timeline trimmed the old way is never read again
export function playbackKey(matchId: string, build: string, version: number): string {
  return `playback/${matchId}/${build}/${version}.json.gz`
}

// the trims of the replay api's data and timeline go up one whenever they keep something new, apart from the versions
// the contracts carry, which only change when a field changes. 1 was the first trim of each
export const REPLAY_DATA_TRIM = 2
export const REPLAY_TIMELINE_TRIM = 5

// trimmed from the line of one build by one trim. a new trim gives a new key, so data trimmed the old way is never
// read again
export function replayDataKey(digest: string, build: string, trim: number): string {
  return `replay-data/${digest.replace(/^sha256:/, '')}/${build}/${trim}.json.gz`
}

// the full timeline, kept like the data
export function replayTimelineKey(digest: string, build: string, trim: number): string {
  return `replay-timeline/${digest.replace(/^sha256:/, '')}/${build}/${trim}.json.gz`
}

import { createHash } from 'node:crypto'

// sha256:<hex> becomes replays/<hex>.replay
export function replayKey(digest: string): string {
  return `replays/${digest.replace(/^sha256:/, '')}.replay`
}

// one per result a worker sends, named by an id of its own: a re-parse never overwrites the line still in use, and a
// result that is refused only deletes its own, also when the same one was sent twice. it is written before the result
// knows whether the line becomes a match's timeline or an extract, so the name fits both
export function lineKey(digest: string, build: string, resultId: string): string {
  return `lines/${digest.replace(/^sha256:/, '')}/${build}-${resultId}.json.gz`
}

export const MATCH_ART_FOLDER = 'matches'
export const ART_PACK_FILE = 'art.pack'

// one per export attempt, named by its lease, so an attempt that lost its lease never overwrites the manifest in use
export function manifestKey(matchId: string, build: string, leaseToken: string): string {
  return `${MATCH_ART_FOLDER}/${matchId}/${build}-${leaseToken}/manifest.json`
}

// the manifest and the match's other own files in one object, in the same place
export function artPackKey(matchId: string, build: string, leaseToken: string): string {
  return `${MATCH_ART_FOLDER}/${matchId}/${build}-${leaseToken}/${ART_PACK_FILE}`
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

// goes up one whenever the replay api's timeline keeps something new, apart from the version its contract carries,
// which only changes when a field changes. 1 was the first trim
export const REPLAY_TIMELINE_TRIM = 10

// the replay api's data was kept like its timeline until 22 december 2026, in trims 1 and 2. nothing reads those
// copies, but they still go with their extract or match
export const KEPT_DATA_TRIMS = [1, 2]

export function replayDataKey(digest: string, build: string, trim: number): string {
  return `replay-data/${digest.replace(/^sha256:/, '')}/${build}/${trim}.json.gz`
}

// trimmed from the line of one build by one trim. a new trim gives a new key, so a timeline trimmed the old way is
// never read again
export function replayTimelineKey(digest: string, build: string, trim: number): string {
  return `replay-timeline/${digest.replace(/^sha256:/, '')}/${build}/${trim}.json.gz`
}

import { KEPT_DATA_TRIMS, playbackKey, REPLAY_TIMELINE_TRIM, replayDataKey, replayTimelineKey } from './domain/keys'
import type { ObjectStore } from './domain/object-store'
import { PLAYBACK_VERSION } from './playback'

export type KeptLine = {
  digest: string
  build: string
  lineKey: string
  // null for an extract
  matchId: string | null
}

// a line and everything trimmed from it. the copies are named by their build, so nothing
// finds them once the row moves to another build. a line read before a trim went up has the older trims' copies too
export async function deleteLineAndCopies(objectStore: ObjectStore, line: KeptLine): Promise<void> {
  const { digest, build, lineKey, matchId } = line

  const keys = [
    lineKey,
    ...KEPT_DATA_TRIMS.map((trim) => replayDataKey(digest, build, trim)),
    ...upTo(REPLAY_TIMELINE_TRIM).map((trim) => replayTimelineKey(digest, build, trim)),
    ...(matchId ? upTo(PLAYBACK_VERSION).map((version) => playbackKey(matchId, build, version)) : []),
  ]

  await Promise.all(keys.map((key) => objectStore.delete(key)))
}

function upTo(last: number): number[] {
  return Array.from({ length: last }, (_, index) => index + 1)
}

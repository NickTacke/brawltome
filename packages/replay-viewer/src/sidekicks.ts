import type { CameraTrack, SidekickTrack, Timeline } from '@brawltome/replay-core'
import { sidekickTrack } from '@brawltome/replay-core'
import type { Match } from './match'

const tracks = new WeakMap<CameraTrack | Timeline, SidekickTrack>()

// sidekicksFor is the match's sidekicks as they fly by a camera, or with the whole stage in view without one. each is
// played through once and kept as long as its camera is
export function sidekicksFor(match: Match, camera: CameraTrack | undefined): SidekickTrack {
  const key = camera ?? match.timeline
  const kept = tracks.get(key) ?? sidekickTrack(match.timeline, (step) => camera?.at(step) ?? match.bounds)

  tracks.set(key, kept)

  return kept
}

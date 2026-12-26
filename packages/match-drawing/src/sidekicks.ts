import type { CameraTrack, Rect, SidekickTrack, Timeline } from '@brawltome/replay-core'
import { sidekickTrack } from '@brawltome/replay-core'
import type { Match } from './match'
import { wholeStageView } from './match'

const byCamera = new WeakMap<CameraTrack, SidekickTrack>()
const byStage = new WeakMap<Timeline, SidekickTrack>()
const byBlastZones = new WeakMap<Timeline, SidekickTrack>()

// each is played through once and kept as long as its camera or its match is
function keptFor<Key extends object>(
  tracks: WeakMap<Key, SidekickTrack>,
  key: Key,
  timeline: Timeline,
  viewAt: (step: number) => Rect,
): SidekickTrack {
  const track = tracks.get(key) ?? sidekickTrack(timeline, viewAt)

  tracks.set(key, track)

  return track
}

// sidekicksFor is the match's sidekicks as they fly by a camera, or by the whole stage without one
export function sidekicksFor(
  match: Match,
  camera: CameraTrack | undefined,
  isShowingBlastZones = false,
): SidekickTrack {
  const { timeline, bounds } = match

  if (camera) {
    return keptFor(byCamera, camera, timeline, (step) => camera.at(step) ?? bounds)
  }

  const view = wholeStageView(match, isShowingBlastZones)

  return keptFor(isShowingBlastZones ? byBlastZones : byStage, timeline, timeline, () => view)
}

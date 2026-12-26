import { stepOfTime } from '../../viewer/use-viewer-review'
import type { Clip } from '../clips/clip'
import type { MatchReplay } from '../replay/match-replay'
import type { Picture } from '../replay/StillPicture'
import { filmCamera } from './camera'
import { planIn } from './pace'

// a hit shows two steps late, once the target is in the pose it knocks them into
const impactMs = 34

// the clip's first hit as its film frames it, so a film that starts over this still does not jump
export function stillOf(replay: MatchReplay, clip: Clip): Picture {
  const plan = planIn(replay, clip)
  const step = stepOfTime(replay.source, clip.startMs + (clip.hits[0]?.offsetMs ?? 0) + impactMs)

  return (aspectRatio, widthPx) => ({
    step,
    view: filmCamera(replay, clip, plan, { aspectRatio, widthPx })(step),
    showBubbles: clip.slots,
    showOverlays: true,
  })
}

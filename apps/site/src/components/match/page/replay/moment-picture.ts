import { positionAt } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { StoryMoment } from '../match-story'
import { closeUpView } from './framing'
import type { MatchReplay } from './match-replay'
import type { Picture } from './StillPicture'

// a hit shows two steps late, once the target is in the pose it knocks them into
const impactSteps = 2

// the players at a moment, close enough to see what they are doing
export function closeUpAt({ source, timeline }: MatchReplay, timeMs: number, slots: Array<number | null>): Picture {
  const step = stepOfTime(source, timeMs) + impactSteps

  const players = slots.flatMap((slot) => {
    const at = slot === null ? null : positionAt(timeline, slot, step)

    return at ? [{ x: at.x, y: at.y }] : []
  })

  return (aspectRatio) =>
    players.length > 0 ? { step, view: closeUpView(players, aspectRatio), showBubbles: false } : null
}

// an opening's first hit, or for one that took the stock the hit that did
export function momentPictureOf(replay: MatchReplay, { startMs, attacker, victim, ko }: StoryMoment): Picture {
  return closeUpAt(replay, ko?.flightFromMs ?? startMs, [attacker, victim])
}

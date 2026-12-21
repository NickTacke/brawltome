import { positionAt } from '@brawltome/replay-core'
import { stepOfTime } from '../../viewer/use-viewer-review'
import type { StoryMoment } from '../match-story'
import { closeUpView } from './framing'
import { impactSteps, koPictureOf } from './ko-picture'
import type { MatchReplay } from './match-replay'
import type { Picture } from './StillPicture'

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
export function momentPictureOf(replay: MatchReplay, moment: StoryMoment): Picture {
  const exit = moment.ko ? replay.exits.find((entry) => entry.ko === moment.ko) : undefined

  return exit ? koPictureOf(replay, exit) : closeUpAt(replay, moment.startMs, [moment.attacker, moment.victim])
}

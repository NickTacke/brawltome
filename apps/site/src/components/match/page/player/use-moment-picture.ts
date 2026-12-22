import { useMemo } from 'react'
import type { StoryMoment } from '../match-story'
import type { MatchReplay } from '../replay/match-replay'
import { closeUpAt } from '../replay/moment-picture'
import type { Picture } from '../replay/StillPicture'

// the first hit of a moment as the replay drew it, with both players in it
export function useMomentPicture(replay: MatchReplay | null, { startMs, victim, attacker }: StoryMoment): Picture {
  return useMemo(
    () => (replay ? closeUpAt(replay, startMs, [victim, attacker]) : () => null),
    [replay, startMs, victim, attacker],
  )
}

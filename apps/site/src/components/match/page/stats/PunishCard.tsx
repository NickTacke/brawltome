import type { HabitMoment } from '@brawltome/contracts'
import { useMemo } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import { clipOfHabit } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { closeUpAt } from '../replay/moment-picture'
import { StillPicture } from '../replay/StillPicture'
import { punishOf } from './habit-punish'
import { cardPress, picturePress } from './mark-look'

type PunishCardProps = { moment: HabitMoment; slot: number; story: MatchStory; replay: MatchReplay | null }

// one time a habit was punished: the hit, what it cost and the string that did it
export function PunishCard({ moment, slot, story, replay }: PunishCardProps) {
  const mark = useClipMarks()
  const { opening, hitMs } = useMemo(() => punishOf(moment, story, slot), [moment, story, slot])
  const attacker = opening?.attacker ?? null

  const picture = useMemo(
    () => (replay ? closeUpAt(replay, hitMs, [slot, attacker]) : () => null),
    [replay, hitMs, slot, attacker],
  )

  return (
    <button
      type="button"
      className={`group min-w-0 self-start text-left max-sm:w-72 max-sm:shrink-0 max-sm:snap-center ${cardPress}`}
      {...mark([clipOfHabit(story, moment, slot, opening)])}
    >
      <StillPicture
        picture={picture}
        label={`Punished at ${momentClock(moment.timeMs)}`}
        className={`aspect-[2/1] ${picturePress}`}
      />
      <span className="mt-2.5 flex items-start gap-3">
        <span className="text-2xl leading-7 font-bold tracking-tight text-strong tabular-nums">
          {formatDamage(moment.costDamage)}
        </span>
        <span className="min-w-0 flex-1">
          {opening ? <MoveChips hits={opening.hits} attacker={attacker} look="plain" /> : null}
        </span>
        <span className="text-sm leading-7 text-soft tabular-nums">{momentClock(moment.timeMs)}</span>
      </span>
    </button>
  )
}

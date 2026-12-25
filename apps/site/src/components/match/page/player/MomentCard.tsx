import { formatDamage, momentClock } from '../../match-format'
import type { Clip } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { StoryHit, StoryMoment } from '../match-story'
import { isFall, saidHitsOf } from '../match-story'
import { KoDamage } from '../moments/KoDamage'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { StillPicture } from '../replay/StillPicture'
import { cardPress, picturePress } from '../stats/mark-look'
import { useMomentPicture } from './use-moment-picture'

function spokenMoment(moment: StoryMoment, hits: StoryHit[], caption: string): string {
  const { startMs, damage, ko } = moment

  if (ko && isFall(ko)) {
    return `${momentClock(startMs)}, fell out at ${formatDamage(ko.damage)}`
  }

  const parts = [momentClock(startMs), caption, hits.map(({ code }) => code).join(', ')]

  if (damage > 0) {
    parts.push(`${formatDamage(damage)} damage`)
  }

  if (ko) {
    parts.push(`KO at ${formatDamage(ko.damage)}`)
  }

  return parts.filter(Boolean).join(', ')
}

type MomentCardProps = {
  moment: StoryMoment
  // the times it is one of, which the replay steps on through
  clips: Clip[]
  index: number
  // what led to it, in a few words
  caption: string
  replay: MatchReplay | null
  // the only one has the room of two
  isAlone: boolean
}

// one time it happened, large: the first hit as the replay drew it, what it cost, the string that did it and what led
// to it
export function MomentCard({ moment, clips, index, caption, replay, isAlone }: MomentCardProps) {
  const mark = useClipMarks()
  const picture = useMomentPicture(replay, moment)
  const clip = clips[index]
  const { attacker, startMs, damage, ko } = moment
  const hits = saidHitsOf(moment)

  return (
    <button
      type="button"
      tabIndex={index === 0 ? 0 : -1}
      aria-label={spokenMoment(moment, hits, caption)}
      className={`group min-w-0 self-start text-left max-lg:shrink-0 max-lg:snap-start ${isAlone ? 'col-span-2 max-lg:w-full' : 'max-lg:w-64'} ${cardPress}`}
      {...mark(clip ? [clip] : [], { clips, index })}
    >
      <StillPicture
        picture={picture}
        label={caption || 'The hit'}
        className={`mb-2.5 w-full ${isAlone ? 'h-88 max-2xl:h-72 max-lg:h-48' : 'h-44 max-2xl:h-36'} ${picturePress}`}
      />
      <span className="flex items-start gap-2.5">
        {moment.hits.length > 0 ? (
          <span className="text-2xl leading-7 font-bold tracking-tight text-strong tabular-nums">
            {formatDamage(damage)}
          </span>
        ) : null}
        <span className="min-w-0 flex-1 py-0.5">
          <MoveChips hits={hits} attacker={attacker} look="small" />
        </span>
        {ko ? <KoDamage koDamage={ko.damage} lineHeight="h-7 leading-7" /> : null}
      </span>
      <span className="mt-1.5 flex justify-between gap-3 text-sm text-soft">
        <span className="truncate">{caption}</span>
        <span className="tabular-nums">{momentClock(startMs)}</span>
      </span>
    </button>
  )
}

import { use } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import type { Clip } from '../clips/clip'
import { useClipMarks } from '../clips/clip-marks'
import type { StoryHit, StoryMoment } from '../match-story'
import { isFall, killingHitsOf } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { StillPicture } from '../replay/StillPicture'
import { StillsContext } from '../replay/stills'
import { cardPress, picturePress } from '../stats/mark-look'
import { useMomentPicture } from './use-moment-picture'

export type MomentMarkProps = {
  moment: StoryMoment
  // the times it is one of, which the replay steps on through
  clips: Clip[]
  index: number
  // what led to it, in a few words
  caption: string
  // the same in a word or two, for a small picture
  detail?: string
  replay: MatchReplay | null
}

export function spokenMoment(moment: StoryMoment, hits: StoryHit[], caption: string): string {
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

// one time it happened, small enough for all of them to stand side by side: the first hit as the replay drew it and
// what it cost
export function MomentThumb({ moment, clips, index, caption, detail = '', replay }: MomentMarkProps) {
  const mark = useClipMarks()
  const { canDraw } = use(StillsContext)
  const picture = useMomentPicture(replay, moment)
  const clip = clips[index]
  const { attacker, damage, ko } = moment
  const hits = moment.hits.length > 0 || !ko ? moment.hits : killingHitsOf(ko)

  return (
    <button
      type="button"
      tabIndex={index === 0 ? 0 : -1}
      aria-label={spokenMoment(moment, hits, caption)}
      className={`group min-w-0 text-left max-sm:w-36 max-sm:shrink-0 max-sm:snap-start ${cardPress}`}
      {...mark(clip ? [clip] : [], { clips, index })}
    >
      {canDraw ? (
        <StillPicture
          picture={picture}
          label={caption || 'The hit'}
          className={`aspect-[16/10] w-full ${picturePress}`}
        />
      ) : (
        <MoveChips hits={hits} attacker={attacker} look="small" />
      )}
      <span className="mt-1.5 flex items-baseline gap-1.5 leading-none">
        {moment.hits.length > 0 ? (
          <span className="text-[0.9375rem] font-bold text-strong tabular-nums">{formatDamage(damage)}</span>
        ) : null}
        {ko ? <span className="text-xs font-bold text-strong">KO</span> : null}
        <span className="min-w-0 truncate text-[0.8125rem] text-soft tabular-nums">{detail}</span>
      </span>
    </button>
  )
}

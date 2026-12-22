import { useMemo, useState } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import type { Clip } from '../clips/clip'
import type { ClipSet } from '../clips/clip-marks'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryHit, StoryMoment } from '../match-story'
import { isFall, killingHitsOf } from '../match-story'
import { MoveChips } from '../moments/MoveChips'
import type { MatchReplay } from '../replay/match-replay'
import { closeUpAt } from '../replay/moment-picture'
import { StillPicture } from '../replay/StillPicture'
import { MoreButton } from '../stats/MoreButton'
import { cardPress, picturePress } from '../stats/mark-look'
import { clipOfMoment } from './moment-clip'

const cardsShown = 4

type MomentCardProps = {
  moment: StoryMoment
  // what led to it, in a few words
  caption: string
  clip: Clip | null
  // every time it happened, so the replay can step on to the others
  clips: Clip[]
  replay: MatchReplay | null
  isTabStop: boolean
}

function spokenOf({ startMs, damage, ko }: StoryMoment, hits: StoryHit[], caption: string): string {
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

// one time it happened: the first hit as the replay drew it, what it cost and the string that did it
function MomentCard({ moment, caption, clip, clips, replay, isTabStop }: MomentCardProps) {
  const mark = useClipMarks()
  const { attacker, victim, startMs, damage, ko } = moment
  const set: ClipSet | undefined = clip ? { clips, index: clips.indexOf(clip) } : undefined
  const hits = moment.hits.length > 0 || !ko ? moment.hits : killingHitsOf(ko)

  const picture = useMemo(
    () => (replay ? closeUpAt(replay, startMs, [victim, attacker]) : () => null),
    [replay, startMs, victim, attacker],
  )

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={spokenOf(moment, hits, caption)}
      className={`group min-w-0 self-start text-left max-sm:w-64 max-sm:shrink-0 max-sm:snap-start ${cardPress}`}
      {...mark(clip ? [clip] : [], set)}
    >
      <StillPicture
        picture={picture}
        label={caption || 'The hit'}
        className={`mb-2.5 h-48 w-full max-2xl:h-40 ${picturePress}`}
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
        {ko ? (
          <span className="flex h-7 shrink-0 items-baseline gap-1.5 leading-7">
            <span className="text-[0.8125rem] font-bold text-strong">KO</span>
            <span className="text-lg font-bold tabular-nums" style={{ color: damageTextColour(ko.damage) }}>
              {formatDamage(ko.damage)}
            </span>
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 flex justify-between gap-3 text-sm text-soft">
        <span className="truncate">{caption}</span>
        <span className="tabular-nums">{momentClock(startMs)}</span>
      </span>
    </button>
  )
}

const columnsBy: Record<number, string> = { 1: 'sm:grid-cols-2', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3' }

type MomentCardsProps = {
  label: string
  moments: StoryMoment[]
  captionOf: (moment: StoryMoment) => string
  story: MatchStory
  replay: MatchReplay | null
}

// the times something happened, the worst or the best first, a row of them and the rest behind a press
export function MomentCards({ label, moments, captionOf, story, replay }: MomentCardsProps) {
  const [isWhole, setIsWhole] = useState(false)
  const shown = isWhole ? moments : moments.slice(0, cardsShown)

  const clipBy = useMemo(
    () => new Map(moments.map((moment) => [moment, clipOfMoment(story, moment)])),
    [story, moments],
  )

  const clips = useMemo(() => [...clipBy.values()].filter((clip) => clip !== null), [clipBy])
  const columns = columnsBy[moments.length] ?? 'sm:grid-cols-2 xl:grid-cols-4'

  return (
    <div className="min-w-0">
      <div
        role="toolbar"
        tabIndex={-1}
        aria-label={label}
        onKeyDown={walkMarks}
        className={`grid gap-x-4 gap-y-7 outline-none max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:scroll-px-4 max-sm:gap-3 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 ${columns}`}
      >
        {shown.map((moment, index) => (
          <MomentCard
            key={moment.key}
            moment={moment}
            caption={captionOf(moment)}
            clip={clipBy.get(moment) ?? null}
            clips={clips}
            replay={replay}
            isTabStop={index === 0}
          />
        ))}
      </div>
      {moments.length > cardsShown ? (
        <MoreButton
          isWhole={isWhole}
          label={`${moments.length - cardsShown} more`}
          onPress={() => setIsWhole(!isWhole)}
        />
      ) : null}
    </div>
  )
}

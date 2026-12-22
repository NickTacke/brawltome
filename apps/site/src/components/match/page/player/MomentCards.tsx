import { useMemo, useState } from 'react'
import { formatDamage, momentClock } from '../../match-format'
import { damageTextColour } from '../../match-styles'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryMoment } from '../match-story'
import { killingHitsOf } from '../match-story'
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
  story: MatchStory
  replay: MatchReplay | null
  isTabStop: boolean
}

// one time it happened: the first hit as the replay drew it, what it cost and the string that did it
function MomentCard({ moment, caption, story, replay, isTabStop }: MomentCardProps) {
  const mark = useClipMarks()
  const { attacker, victim, startMs, damage, ko } = moment
  const clip = useMemo(() => clipOfMoment(story, moment), [story, moment])
  const hits = moment.hits.length > 0 || !ko ? moment.hits : killingHitsOf(ko)

  const picture = useMemo(
    () => (replay ? closeUpAt(replay, startMs, [victim, attacker]) : () => null),
    [replay, startMs, victim, attacker],
  )

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(startMs)}, ${hits.map(({ code }) => code).join(', ')}, ${formatDamage(damage)} damage${ko ? ', KO' : ''}`}
      className={`group min-w-0 self-start text-left max-sm:w-64 max-sm:shrink-0 max-sm:snap-start ${cardPress}`}
      {...mark(clip ? [clip] : [])}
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
            story={story}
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

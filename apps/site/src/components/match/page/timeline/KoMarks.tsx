import { memo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { isFall } from '../match-story'
import { koPlacesOf } from './ko-places'
import { shareOf } from './timeline-place'

type KoMarkProps = { ko: StoryKo; left: string | undefined; story: MatchStory; isTabStop: boolean }

// who took the stock, or in grey who fell
function KoMark({ ko, left, story, isTabStop }: KoMarkProps) {
  const mark = useClipMarks()
  const hasFallen = isFall(ko)
  const by = hasFallen ? ko.victim : ko.killer
  const nameOf = (slot: number | null) => story.players.find((player) => player.slot === slot)?.name
  const actor = story.players.find((player) => player.slot === by)
  const byWhom = hasFallen ? ', a fall' : `, by ${nameOf(by)}`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(ko.timeMs)}, KO: ${nameOf(ko.victim)} at ${formatDamage(ko.damage)}${byWhom}`}
      className="group pointer-events-auto absolute inset-y-0 flex w-(--face-step) -translate-x-1/2 items-center justify-center outline-none enabled:cursor-pointer @max-[560px]:pointer-events-none"
      style={{ left }}
      {...mark([clipOfKo(story, ko)])}
    >
      {actor ? (
        <LegendMark
          player={actor}
          slot={actor.slot}
          className={`size-[18px] rounded transition-[scale] duration-100 group-[:enabled:hover]:scale-120 group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-primary @max-[560px]:size-3.5 @max-[560px]:rounded-sm @max-[560px]:ring-[1.5px] ${hasFallen ? 'grayscale' : ''}`}
          isDecorative
        />
      ) : null}
    </button>
  )
}

// the KOs on the seek line, each to look at and to play. a finger has no room between them on a small stage, where a
// press only seeks
export const KoMarks = memo(function KoMarks({ story }: { story: MatchStory }) {
  const places = koPlacesOf(story.kos.map((ko) => shareOf(ko.timeMs, story.durationMs)))

  return (
    <div
      role="toolbar"
      tabIndex={-1}
      aria-label="KOs"
      data-mini-over
      onKeyDown={walkMarks}
      className="pointer-events-none absolute inset-0 outline-none [--face-step:1.4375rem] @max-[560px]:[--face-step:1.125rem]"
    >
      {story.kos.map((ko, index) => (
        <KoMark key={`${ko.victim}-${ko.timeMs}`} ko={ko} left={places[index]} story={story} isTabStop={index === 0} />
      ))}
    </div>
  )
})

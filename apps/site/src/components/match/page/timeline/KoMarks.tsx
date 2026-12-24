import { memo, useMemo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory } from '../match-story'
import { isFall } from '../match-story'
import type { KoPlace } from './ko-places'
import { koPlacesOf } from './ko-places'

type KoMarkProps = KoPlace & { story: MatchStory; isTabStop: boolean }

// who took the stock, or in grey who fell
function KoMark({ ko, at, nudge, story, isTabStop }: KoMarkProps) {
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
      className="group pointer-events-auto absolute inset-y-0 flex -translate-x-1/2 items-center outline-none enabled:cursor-pointer"
      style={{ left: `calc(${at * 100}% + ${nudge} * var(--face-step))` }}
      {...mark([clipOfKo(story, ko)])}
    >
      {actor ? (
        <LegendMark
          player={actor}
          slot={actor.slot}
          className={`size-5 rounded transition-[scale] duration-100 group-[:enabled:hover]:scale-115 group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-primary max-lg:size-4 max-lg:rounded-sm ${hasFallen ? 'grayscale' : ''}`}
          isDecorative
        />
      ) : null}
    </button>
  )
}

// the KOs on the seek line, each to look at and to play
export const KoMarks = memo(function KoMarks({ story }: { story: MatchStory }) {
  const places = useMemo(() => koPlacesOf(story), [story])

  return (
    <div
      role="toolbar"
      tabIndex={-1}
      aria-label="KOs"
      data-mini-over
      onKeyDown={walkMarks}
      className="relative h-5 outline-none [--face-step:1.5rem] max-lg:[--face-step:1.125rem]"
    >
      {places.map((place, index) => (
        <KoMark key={`${place.ko.victim}-${place.ko.timeMs}`} {...place} story={story} isTabStop={index === 0} />
      ))}
    </div>
  )
})

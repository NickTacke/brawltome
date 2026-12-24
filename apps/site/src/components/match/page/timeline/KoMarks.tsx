import { memo } from 'react'
import { LegendMark } from '../../LegendMark'
import { formatDamage, momentClock } from '../../match-format'
import { clipOfKo } from '../clips/clip'
import { useClipMarks, walkMarks } from '../clips/clip-marks'
import type { MatchStory, StoryKo } from '../match-story'
import { isFall } from '../match-story'
import { LaneStack } from './DamageLanes'
import type { DamageLane } from './damage-lanes'

type KoMarkProps = { ko: StoryKo; at: number; story: MatchStory; isTabStop: boolean }

// who took the stock, or who fell, where the life ends: in the time its player takes to come back
function KoMark({ ko, at, story, isTabStop }: KoMarkProps) {
  const mark = useClipMarks()
  const by = isFall(ko) ? ko.victim : ko.killer
  const nameOf = (slot: number | null) => story.players.find((player) => player.slot === slot)?.name
  const actor = story.players.find((player) => player.slot === by)
  const byWhom = isFall(ko) ? ', a fall' : `, by ${nameOf(by)}`

  return (
    <button
      type="button"
      tabIndex={isTabStop ? 0 : -1}
      aria-label={`${momentClock(ko.timeMs)}, KO: ${nameOf(ko.victim)} at ${formatDamage(ko.damage)}${byWhom}`}
      className="group pointer-events-auto absolute inset-y-0 flex w-7 items-center enabled:cursor-pointer justify-center outline-none max-lg:w-5"
      style={{ left: `${at * 100}%` }}
      {...mark([clipOfKo(story, ko)])}
    >
      {actor ? (
        <LegendMark
          player={actor}
          slot={actor.slot}
          className="size-(--lane-face,1.25rem) rounded transition-[scale] duration-100 group-[:enabled:hover]:scale-115 group-focus-visible:outline-2 group-focus-visible:outline-offset-3 group-focus-visible:outline-primary max-lg:size-3.5 max-lg:rounded-sm"
          isDecorative
        />
      ) : null}
    </button>
  )
}

// the KOs on the lanes, each to look at and to play
export const KoMarks = memo(function KoMarks({ sides, story }: { sides: DamageLane[][]; story: MatchStory }) {
  const [first] = story.kos

  return (
    <div role="toolbar" tabIndex={-1} aria-label="KOs" data-mini-over onKeyDown={walkMarks} className="outline-none">
      <LaneStack sides={sides}>
        {({ lives }) =>
          lives.map(({ key, to, ko }) =>
            ko ? <KoMark key={key} ko={ko} at={to} story={story} isTabStop={ko === first} /> : null,
          )
        }
      </LaneStack>
    </div>
  )
})

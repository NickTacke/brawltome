import type { StoryMoment } from '../match-story'
import { actorColour } from '../replay/actor-colour'
import { shareOf } from './timeline-place'

// where on the line the openings are that were searched for, in the colour of who landed them
export function FoundMarks({ moments, durationMs }: { moments: StoryMoment[]; durationMs: number }) {
  return (
    <span className="absolute inset-0">
      {moments.map(({ key, startMs, endMs, attacker }) => {
        const start = shareOf(startMs, durationMs)

        return (
          <span
            key={key}
            className="absolute top-1/2 h-2.5 min-w-1 -translate-y-1/2 rounded-[2px] @max-[560px]:h-1.5"
            style={{
              left: `${start * 100}%`,
              width: `${(shareOf(endMs, durationMs) - start) * 100}%`,
              background: actorColour(attacker),
            }}
          />
        )
      })}
    </span>
  )
}

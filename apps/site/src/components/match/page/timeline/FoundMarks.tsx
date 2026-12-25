import { actorColour } from '../replay/actor-colour'
import type { FoundMoment } from '../search/search-option'
import { shareOf } from './timeline-place'

// where on the line the openings are that were searched for, from the hit that was found on, in the colour of who
// landed them
export function FoundMarks({ moments, durationMs }: { moments: FoundMoment[]; durationMs: number }) {
  return (
    <span className="absolute inset-0">
      {moments.map(({ moment: { key, endMs, attacker }, foundMs }) => {
        const start = shareOf(foundMs, durationMs)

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

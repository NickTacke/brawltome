import { eventWhen, ordinal, placementColour } from './esports-format'
import type { FinishPart } from './finish-parts'

const previewed = 3

export function partHint({ results }: FinishPart): string {
  return results.length > previewed ? `Click for all ${results.length}` : 'Click for the sets'
}

// the best few events of a part, for its hover card
export function PartPreview({ part: { results } }: { part: FinishPart }) {
  return (
    <ul className="numeric space-y-1.5 text-sm">
      {results.slice(0, previewed).map((result) => (
        <li key={result.id} className="flex items-baseline gap-2">
          <span className={`w-10 shrink-0 font-bold ${placementColour(result.placement)}`}>
            {ordinal(result.placement)}
          </span>
          <span className="truncate font-semibold text-strong">{result.title}</span>
          <span className="ml-auto shrink-0 text-xs text-soft">{eventWhen(result)}</span>
        </li>
      ))}
    </ul>
  )
}

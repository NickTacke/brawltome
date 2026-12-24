import { formatDayAndMonth } from '../../../lib'
import { changeColour, signed } from './change-look'
import type { ChartPart } from './chart-parts'
import { partLabel } from './chart-parts'

type PartLabelsProps = {
  parts: ChartPart[]
  countMatches: (part: ChartPart) => number
  isCountOpen: boolean
  // the same height for every season, also for one without matches
  hasMatches: boolean
  pickedKey: number | null
  onPick: (part: ChartPart) => void
  className: string
}

type MatchCountProps = { days: string; count: number; isOpen: boolean; isPicked: boolean; onPick: () => void }

function MatchCount({ days, count, isOpen, isPicked, onPick }: MatchCountProps) {
  const words = `${count}${isOpen ? '+' : ''} ${count === 1 && !isOpen ? 'match' : 'matches'}`

  return (
    <button
      type="button"
      aria-label={`${words}, ${days}`}
      aria-pressed={isPicked}
      onClick={onPick}
      className={`relative mt-0.5 block cursor-pointer font-semibold after:absolute after:-inset-x-2 after:-top-1 after:-bottom-2 underline decoration-line underline-offset-3 transition-colors hover:text-strong ${isPicked ? 'text-strong' : 'text-text'}`}
    >
      {words}
    </button>
  )
}

// under the bars what their days brought, and how many matches of them there are to watch
export function PartLabels(props: PartLabelsProps) {
  const { parts, countMatches, isCountOpen, hasMatches, pickedKey, onPick, className } = props
  const counted = parts.map((part) => ({ part, count: countMatches(part) }))

  return (
    <div className={`numeric relative mt-2 text-xs whitespace-nowrap ${hasMatches ? 'h-14' : 'h-9'} ${className}`}>
      {counted.map(({ part, count }) => (
        <div key={part.key} className="absolute" style={{ left: `${part.from * 100}%` }}>
          <span className={`block text-sm leading-[1.125rem] font-bold ${changeColour(part.change)}`}>
            {signed(part.change)}
          </span>
          <span className="block text-soft">
            {parts.length === 1 ? partLabel(part) : formatDayAndMonth(part.start)}
          </span>
          {count > 0 && (
            <MatchCount
              days={partLabel(part)}
              count={count}
              isOpen={isCountOpen}
              isPicked={part.key === pickedKey}
              onPick={() => onPick(part)}
            />
          )}
        </div>
      ))}
    </div>
  )
}

import type { Measure } from './movement'

const measures: Array<{ measure: Measure; words: string }> = [
  { measure: 'total', words: 'Total' },
  { measure: 'rate', words: 'Per minute' },
]

type MeasureSwitchProps = { measure: Measure; onPick: (measure: Measure) => void }

// counts, or how often in a minute of a player's own time in the match
export function MeasureSwitch({ measure, onPick }: MeasureSwitchProps) {
  return (
    <div className="flex items-center gap-1">
      {measures.map((own) => {
        const isPicked = own.measure === measure

        return (
          <button
            key={own.measure}
            type="button"
            aria-pressed={isPicked}
            onClick={() => onPick(own.measure)}
            className={`flex h-9 cursor-pointer items-center rounded-md px-2.5 text-sm font-semibold transition-colors pointer-coarse:h-11 ${isPicked ? 'bg-raised text-strong' : 'text-soft hover:text-strong'}`}
          >
            {own.words}
          </button>
        )
      })}
    </div>
  )
}

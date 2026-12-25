import type { ComboSummary } from '@brawltome/game-player'
import { inputName } from '@brawltome/game-player'
import { barOf, trueRangeOf } from './true-range'

// the rows and the line over them
export const rowColumns =
  'grid grid-cols-[minmax(0,1fr)_8.25rem] items-center gap-x-4 px-3 max-sm:grid-cols-[1fr_5.5rem]'

// what is pressed between two moves
const steps = new Set(['jump', 'chase dodge', 'gravity cancel'])

function Inputs({ inputs }: { inputs: string[] }) {
  // a combo can have the same move twice, only its place tells them apart
  const placed = inputs.map((input, index) => ({ input, place: `${index} ${input}` }))

  return (
    <span className="flex items-center gap-1 text-[0.8125rem] leading-none whitespace-nowrap">
      {placed.map(({ input, place }) => (
        <span
          key={place}
          className={`flex h-6 items-center ${steps.has(input) ? 'px-0.75 text-soft' : 'bg-white/[0.09] px-1.5 font-semibold text-strong'}`}
        >
          {inputName(input)}
        </span>
      ))}
    </span>
  )
}

function TrueBar({ trueAt, isShown }: { trueAt: number[]; isShown: boolean }) {
  const range = trueRangeOf(trueAt)

  if (!range) {
    return <span />
  }

  return (
    <span role="img" aria-label={`true at ${range.from} to ${range.to}%`} className="relative h-1.5 bg-white/[0.12]">
      <span
        className={`absolute inset-y-0 min-w-1 ${isShown ? 'bg-strong' : 'bg-soft'}`}
        style={barOf(range)}
        data-true-range
      />
    </span>
  )
}

type ComboRowProps = { combo: ComboSummary; isShown: boolean; onPick: () => void }

export function ComboRow({ combo, isShown, onPick }: ComboRowProps) {
  return (
    <button
      type="button"
      data-combo={combo.id}
      aria-current={isShown}
      onClick={onPick}
      className={`h-10.5 w-full cursor-pointer rounded-control text-left transition-colors ${rowColumns} ${isShown ? 'bg-raised' : 'hover:bg-white/[0.05]'}`}
    >
      <Inputs inputs={combo.inputs} />
      <TrueBar trueAt={combo.trueAt} isShown={isShown} />
    </button>
  )
}

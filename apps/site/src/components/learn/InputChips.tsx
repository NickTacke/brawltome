import { inputName } from '@brawltome/game-player'
import { MoveChip } from './MoveChip'

// what is pressed between two moves
const steps = new Set(['jump', 'chase dodge', 'gravity cancel'])

export function InputChips({ inputs }: { inputs: string[] }) {
  // a combo can have the same move twice, only its place tells them apart
  const placed = inputs.map((input, index) => ({ input, place: `${index} ${input}` }))

  return (
    <span className="flex items-center gap-1 text-[0.8125rem] leading-none whitespace-nowrap">
      {placed.map(({ input, place }) =>
        steps.has(input) ? (
          <span key={place} className="px-0.75 text-soft">
            {inputName(input)}
          </span>
        ) : (
          <MoveChip key={place} move={input} />
        ),
      )}
    </span>
  )
}

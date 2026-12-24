import { buttonsOf } from '@brawltome/game-core'
import type { Ref } from 'react'
import type { Keys } from '../input/buttons'
import { hasKey, keyLabel } from '../input/buttons'

type InputsProps = { inputs: string[]; keys: Keys; listRef: Ref<HTMLDivElement> }

// what to press, in the player's own keys
export function Inputs({ inputs, keys, listRef }: InputsProps) {
  const numbered = inputs.map((input, index) => ({ input, id: `${index} ${input}` }))

  return (
    <div ref={listRef} className="btg-inputs">
      {numbered.map(({ input, id }) => (
        <span key={id} className="btg-input">
          {buttonsOf(input)
            .filter(hasKey)
            .map((button) => (
              <kbd key={button}>{keyLabel(keys[button])}</kbd>
            ))}
          <span>{input}</span>
        </span>
      ))}
    </div>
  )
}

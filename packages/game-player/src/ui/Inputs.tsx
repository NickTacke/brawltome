import { buttonsOf, isInput } from '@brawltome/game-core'
import type { Ref } from 'react'
import { inputName } from '../combo/names'
import type { Keys } from '../input/buttons'
import { keyLabel } from '../input/buttons'

type InputsProps = { inputs: string[]; keys: Keys; listRef: Ref<HTMLDivElement> }

// what to press, in the player's own keys
export function Inputs({ inputs, keys, listRef }: InputsProps) {
  const numbered = inputs.map((input, index) => ({
    input,
    id: `${index} ${input}`,
    buttons: isInput(input) ? buttonsOf(input) : [],
  }))

  return (
    <div ref={listRef} className="btg-inputs">
      {numbered.map(({ input, id, buttons }) => (
        <span key={id} className="btg-input">
          {buttons.map((button) => (
            <kbd key={button}>{keyLabel(keys[button])}</kbd>
          ))}
          <span>{inputName(input)}</span>
        </span>
      ))}
    </div>
  )
}

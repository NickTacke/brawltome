import type { SubmitEvent } from 'react'
import { useState } from 'react'
import { plainText } from '../../lib'
import { useFocusOnShow } from '../use-focus-on-show'
import { listRowStyle, quietButtonStyle, rowButtonStyle } from './account-styles'

const longestName = 40

type NewKeyFormProps = { hasFailed: boolean; onCreate: (name: string) => void; onClose: () => void }

// the row the key will have in the list, while it only has a name to type
export function NewKeyForm({ hasFailed, onCreate, onClose }: NewKeyFormProps) {
  const [name, setName] = useState('')
  const trimmedName = plainText(name).trim()
  // the button that opened the form is not where the typing happens
  const nameInput = useFocusOnShow<HTMLInputElement>()

  function submit(event: SubmitEvent) {
    event.preventDefault()

    if (trimmedName) {
      onCreate(trimmedName)
    }
  }

  return (
    <li className={`bg-white/[0.05]! ${listRowStyle}`}>
      <form onSubmit={submit} className="flex h-full items-center gap-2">
        <input
          ref={nameInput}
          value={name}
          maxLength={longestName}
          aria-label="Key name"
          placeholder="Key name"
          autoComplete="off"
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => event.key === 'Escape' && onClose()}
          className="h-full min-w-0 flex-1 bg-transparent font-semibold text-strong outline-none placeholder:font-normal placeholder:text-soft/70"
        />
        {hasFailed && (
          <span role="alert" className="text-sm font-medium whitespace-nowrap text-red-400">
            Not saved
          </span>
        )}
        <button type="button" onClick={onClose} className={quietButtonStyle}>
          Cancel
        </button>
        <button type="submit" disabled={!trimmedName} className={rowButtonStyle}>
          {hasFailed ? 'Retry' : 'Create'}
        </button>
      </form>
    </li>
  )
}

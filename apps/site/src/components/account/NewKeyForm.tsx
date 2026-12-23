import type { SubmitEvent } from 'react'
import { useState } from 'react'
import { buttonStyle, quietButtonStyle } from './account-styles'

const longestName = 40

type NewKeyFormProps = { isBusy: boolean; onCreate: (name: string) => void; onClose: () => void }

export function NewKeyForm({ isBusy, onCreate, onClose }: NewKeyFormProps) {
  const [name, setName] = useState('')
  const trimmedName = name.trim()

  function submit(event: SubmitEvent) {
    event.preventDefault()

    if (trimmedName) {
      onCreate(trimmedName)
    }
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-3">
      <input
        // the button that opened the form is gone, so the focus goes on here
        ref={(input) => input?.focus()}
        value={name}
        maxLength={longestName}
        aria-label="Key name"
        placeholder="Key name"
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
        className="h-11 min-w-0 flex-1 rounded-control border border-line bg-transparent px-3.5 text-strong outline-none transition-colors placeholder:text-soft/70 focus:border-soft/60 max-sm:h-10 sm:max-w-80"
      />
      <button type="submit" disabled={isBusy || !trimmedName} className={buttonStyle}>
        Create
      </button>
      <button type="button" onClick={onClose} className={quietButtonStyle}>
        Cancel
      </button>
    </form>
  )
}

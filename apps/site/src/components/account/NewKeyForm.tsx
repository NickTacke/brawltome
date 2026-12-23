import type { SubmitEvent } from 'react'
import { useState } from 'react'
import { mainButtonStyle, sideButtonStyle } from './account-styles'
import type { ApiKeyWrite } from './use-api-keys'

const longestName = 40

type NewKeyFormProps = { isBusy: boolean; onCreate: (name: string) => ApiKeyWrite; onClose: () => void }

export function NewKeyForm({ isBusy, onCreate, onClose }: NewKeyFormProps) {
  const [name, setName] = useState('')
  const trimmedName = name.trim()

  async function submit(event: SubmitEvent) {
    event.preventDefault()

    if (trimmedName && (await onCreate(trimmedName))) {
      onClose()
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-wrap items-center gap-3">
      <input
        // the button that opened the form is gone, so the focus goes on here
        ref={(input) => input?.focus()}
        value={name}
        maxLength={longestName}
        aria-label="Name of the key"
        placeholder="What is it for? My bot, my site…"
        autoComplete="off"
        onChange={(event) => setName(event.target.value)}
        className="h-10 min-w-0 flex-1 basis-60 rounded-control border border-line bg-transparent px-3.5 text-strong outline-none transition-colors placeholder:text-soft/70 focus:border-soft/60"
      />
      <button type="submit" disabled={isBusy || !trimmedName} className={mainButtonStyle}>
        Create key
      </button>
      <button type="button" disabled={isBusy} onClick={onClose} className={sideButtonStyle}>
        Cancel
      </button>
    </form>
  )
}

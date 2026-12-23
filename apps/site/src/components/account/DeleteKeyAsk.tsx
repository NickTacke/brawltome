import type { KeyboardEvent } from 'react'
import { useFocusOnShow } from '../use-focus-on-show'
import { quietButtonStyle, rowButtonStyle } from './account-styles'

type DeleteKeyAskProps = { hasFailed: boolean; onDelete: () => void; onCancel: () => void }

// cancel takes the place and the focus of the button that asked, so a second press there deletes nothing
export function DeleteKeyAsk({ hasFailed, onDelete, onCancel }: DeleteKeyAskProps) {
  const cancelButton = useFocusOnShow<HTMLButtonElement>()
  const cancelOnEscape = (event: KeyboardEvent) => event.key === 'Escape' && onCancel()

  return (
    <div className="flex items-center gap-1">
      {hasFailed && (
        <span role="alert" className="text-sm font-medium whitespace-nowrap text-red-400">
          Not deleted
        </span>
      )}
      <button type="button" onClick={onDelete} onKeyDown={cancelOnEscape} className={`${rowButtonStyle} text-red-400!`}>
        <span>
          Delete<span className="max-sm:hidden"> key</span>
        </span>
      </button>
      <button
        type="button"
        ref={cancelButton}
        onClick={onCancel}
        onKeyDown={cancelOnEscape}
        className={quietButtonStyle}
      >
        Cancel
      </button>
    </div>
  )
}

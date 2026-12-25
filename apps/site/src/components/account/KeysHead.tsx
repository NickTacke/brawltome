import { MAX_API_KEYS } from '@brawltome/contracts/limits'
import { ArrowUpRight, Plus } from 'lucide-react'
import type { RefObject } from 'react'
import { buttonStyle, quietButtonStyle, sectionTitleStyle } from './account-styles'

const docsUrl = 'https://api.brawltome.app/docs'

type KeysHeadProps = {
  isFull: boolean
  isBusy: boolean
  newKeyButton: RefObject<HTMLButtonElement | null>
  onStart: () => void
}

export function KeysHead({ isFull, isBusy, newKeyButton, onStart }: KeysHeadProps) {
  return (
    <div className="flex h-11 items-center gap-2">
      <h2 className={`flex-1 ${sectionTitleStyle}`}>API keys</h2>
      <a href={docsUrl} className={quietButtonStyle}>
        Docs
        <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </a>
      {isFull ? (
        <span className="px-2 text-sm text-soft">
          {MAX_API_KEYS} of {MAX_API_KEYS}
        </span>
      ) : (
        <button type="button" ref={newKeyButton} disabled={isBusy} onClick={onStart} className={buttonStyle}>
          <Plus className="-ml-0.5 size-4" aria-hidden="true" />
          New key
        </button>
      )}
    </div>
  )
}

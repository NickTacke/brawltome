import type { AccountApiKeyContract } from '@brawltome/contracts'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { timeAgo } from '../../lib'
import { iconButtonStyle, listRowStyle } from './account-styles'
import { DeleteKeyAsk } from './DeleteKeyAsk'

type ApiKeyRowProps = {
  apiKey: AccountApiKeyContract
  hasFailed: boolean
  onDelete: () => void
  onCancel: () => void
}

// asking before a delete keeps the last use in sight: whether a key is still in use is what decides it
export function ApiKeyRow({ apiKey, hasFailed, onDelete, onCancel }: ApiKeyRowProps) {
  const [isAsking, setIsAsking] = useState(false)

  function cancel() {
    setIsAsking(false)
    onCancel()
  }

  return (
    <li className={`flex items-center gap-4 ${listRowStyle} ${isAsking ? 'bg-white/[0.05]!' : ''}`}>
      <span className="min-w-0 truncate font-semibold text-strong max-sm:flex-1 sm:w-40 sm:shrink-0">
        {apiKey.name}
      </span>
      <span className="flex-1 font-mono text-sm text-soft max-sm:hidden">{apiKey.prefix}…</span>
      <span
        suppressHydrationWarning
        className={`text-sm whitespace-nowrap ${isAsking ? 'font-semibold text-strong' : 'text-soft'} ${isAsking && hasFailed ? 'max-sm:hidden' : ''}`}
      >
        {apiKey.lastUsedAt ? `Used ${timeAgo(apiKey.lastUsedAt)}` : 'Never used'}
      </span>
      {isAsking ? (
        <DeleteKeyAsk hasFailed={hasFailed} onDelete={onDelete} onCancel={cancel} />
      ) : (
        <button
          type="button"
          aria-label={`Delete ${apiKey.name}`}
          onClick={() => setIsAsking(true)}
          className={`-mr-2 ${iconButtonStyle}`}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      )}
    </li>
  )
}

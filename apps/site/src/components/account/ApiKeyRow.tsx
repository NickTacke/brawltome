import type { AccountApiKeyContract } from '@brawltome/contracts'
import { useState } from 'react'
import { formatDay, timeAgo } from '../../lib'
import { mainButtonStyle, sideButtonStyle } from './account-styles'
import type { ApiKeyWrite } from './use-api-keys'

type ApiKeyRowProps = {
  apiKey: AccountApiKeyContract
  isBusy: boolean
  onDelete: () => ApiKeyWrite
}

const rowStyle = 'flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 py-2'

export function ApiKeyRow({ apiKey, isBusy, onDelete }: ApiKeyRowProps) {
  const [isAsking, setIsAsking] = useState(false)

  if (isAsking) {
    return (
      <li className={rowStyle}>
        <p className="min-w-0 flex-1 basis-60 text-text">
          Delete <span className="font-semibold text-strong">{apiKey.name}</span>? Whatever uses it stops working right
          away.
        </p>
        <div className="flex gap-3">
          <button type="button" disabled={isBusy} onClick={() => void onDelete()} className={mainButtonStyle}>
            Delete key
          </button>
          <button type="button" disabled={isBusy} onClick={() => setIsAsking(false)} className={sideButtonStyle}>
            Cancel
          </button>
        </div>
      </li>
    )
  }

  return (
    <li className={rowStyle}>
      <span className="min-w-0 flex-1 basis-40 truncate font-semibold text-strong">{apiKey.name}</span>
      <span className="font-mono text-sm text-soft">{apiKey.prefix}…</span>
      <span className="w-40 text-sm text-soft max-md:hidden">Created {formatDay(apiKey.createdAt)}</span>
      <span className="w-32 text-sm text-soft max-md:flex-1">
        {apiKey.lastUsedAt ? `Used ${timeAgo(apiKey.lastUsedAt)}` : 'Not used yet'}
      </span>
      <button
        type="button"
        aria-label={`Delete ${apiKey.name}`}
        onClick={() => setIsAsking(true)}
        className="text-sm font-semibold text-soft transition-colors hover:text-strong"
      >
        Delete
      </button>
    </li>
  )
}

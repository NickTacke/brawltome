import type { AccountApiKeyContract } from '@brawltome/contracts'
import { Check, Copy, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { timeAgo } from '../../lib'
import { iconButtonStyle, listRowStyle, quietButtonStyle, rowButtonStyle } from './account-styles'

const nameStyle = 'min-w-0 truncate font-semibold text-strong max-sm:flex-1 sm:w-40 sm:shrink-0'

const copyLabels = { ready: 'Copy', copied: 'Copied', failed: 'Copy by hand' }

function CopyButton({ text }: { text: string }) {
  const [copy, setCopy] = useState<keyof typeof copyLabels>('ready')
  const Icon = copy === 'copied' ? Check : Copy

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <button type="button" onClick={() => void copyText()} className={rowButtonStyle}>
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{copyLabels[copy]}</span>
    </button>
  )
}

// the only time the whole key can be read
export function NewApiKeyRow({ apiKey, secret }: { apiKey: AccountApiKeyContract; secret: string }) {
  return (
    <li
      className={`flex items-center gap-4 ${listRowStyle} bg-white/[0.05]! max-sm:h-auto! max-sm:flex-wrap max-sm:gap-y-1 max-sm:py-3`}
    >
      <span className={nameStyle}>{apiKey.name}</span>
      <code className="min-w-0 flex-1 font-mono text-sm break-all text-strong select-all max-sm:order-last max-sm:basis-full">
        {secret}
      </code>
      <span className="text-sm whitespace-nowrap text-soft">Shown once</span>
      <CopyButton text={secret} />
    </li>
  )
}

type ApiKeyRowProps = { apiKey: AccountApiKeyContract; isBusy: boolean; onDelete: () => void }

export function ApiKeyRow({ apiKey, isBusy, onDelete }: ApiKeyRowProps) {
  const [isAsking, setIsAsking] = useState(false)

  return (
    <li className={`flex items-center gap-4 ${listRowStyle} ${isAsking ? 'bg-white/[0.05]!' : ''}`}>
      <span className={nameStyle}>{apiKey.name}</span>
      <span className="flex-1 font-mono text-sm text-soft max-sm:hidden">{apiKey.prefix}…</span>
      {isAsking ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            // the button that asked is gone, so the focus goes on here
            ref={(button) => button?.focus({ focusVisible: false })}
            onClick={() => setIsAsking(false)}
            className={quietButtonStyle}
          >
            Cancel
          </button>
          <button type="button" disabled={isBusy} onClick={onDelete} className={`${rowButtonStyle} text-red-400!`}>
            Delete key
          </button>
        </div>
      ) : (
        <>
          <span className="text-sm whitespace-nowrap text-soft">
            {apiKey.lastUsedAt ? `Used ${timeAgo(apiKey.lastUsedAt)}` : 'Never used'}
          </span>
          <button
            type="button"
            aria-label={`Delete ${apiKey.name}`}
            onClick={() => setIsAsking(true)}
            className={`-mr-2 ${iconButtonStyle}`}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </>
      )}
    </li>
  )
}

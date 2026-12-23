import { useState } from 'react'
import { mainButtonStyle, sideButtonStyle } from './account-styles'

const buttonText = { ready: 'Copy', copied: 'Copied', failed: 'Copy it by hand' }

export function NewApiKey({ apiKey, onDone }: { apiKey: string; onDone: () => void }) {
  const [copy, setCopy] = useState<keyof typeof buttonText>('ready')

  async function copyKey() {
    try {
      await navigator.clipboard.writeText(apiKey)
      setCopy('copied')
    } catch {
      setCopy('failed')
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <code className="flex min-h-10 min-w-0 items-center rounded-control bg-black/20 px-3.5 py-2 font-mono text-[0.9375rem] break-all text-strong select-all">
          {apiKey}
        </code>
        <button type="button" onClick={() => void copyKey()} className={mainButtonStyle}>
          <span aria-live="polite">{buttonText[copy]}</span>
        </button>
        <button type="button" onClick={onDone} className={sideButtonStyle}>
          Done
        </button>
      </div>
      <p className="mt-2.5 text-sm text-text">
        Copy it now, it isn't shown again. Keep it on your server, never in a page or an app.
      </p>
    </div>
  )
}

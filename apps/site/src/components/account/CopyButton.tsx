import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useFocusOnShow } from '../use-focus-on-show'
import { rowButtonStyle } from './account-styles'

const copyLabels = { ready: 'Copy', copied: 'Copied', failed: 'Copy by hand' }

type CopyButtonProps = {
  text: string
  // what a screen reader hears it copies, where two of them sit close together
  label?: string
  className?: string
  // true where copying is the next thing to do, so the focus starts here
  isNextStep?: boolean
  onCopied?: () => void
}

export function CopyButton({ text, label, className = rowButtonStyle, isNextStep = false, onCopied }: CopyButtonProps) {
  const [copy, setCopy] = useState<keyof typeof copyLabels>('ready')
  const button = useFocusOnShow<HTMLButtonElement>(isNextStep)
  const Icon = copy === 'copied' ? Check : Copy

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text)
      setCopy('copied')
      onCopied?.()
    } catch {
      setCopy('failed')
    }
  }

  return (
    <button type="button" aria-label={label} ref={button} onClick={() => void copyText()} className={className}>
      <Icon className="size-4" aria-hidden="true" />
      <span aria-live="polite">{copyLabels[copy]}</span>
    </button>
  )
}

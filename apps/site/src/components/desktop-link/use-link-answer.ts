import { useRef, useState } from 'react'
import type { LinkAnswer, LinkResult } from './desktop-link-model'

export type LinkAnswerPorts = {
  approve: () => Promise<LinkAnswer>
  deny: () => Promise<LinkAnswer>
  leave: () => Promise<void>
}

export function useLinkAnswer({ approve, deny, leave }: LinkAnswerPorts) {
  const [result, setResult] = useState<LinkResult | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  // a second press can come before the buttons are switched off
  const isBusy = useRef(false)

  async function follow(answer: LinkAnswer) {
    if (answer.kind === 'signedOut') {
      await leave()
    } else if (answer.kind === 'failed') {
      setHasFailed(true)
    } else {
      setResult(answer.kind)
    }
  }

  async function send(ask: () => Promise<LinkAnswer>) {
    if (isBusy.current) {
      return
    }

    isBusy.current = true
    setIsSending(true)
    setHasFailed(false)

    const answer = await ask().catch((): LinkAnswer => ({ kind: 'failed' }))

    await follow(answer)

    setIsSending(false)
    isBusy.current = false
  }

  return { result, isSending, hasFailed, approve: () => send(approve), deny: () => send(deny) }
}

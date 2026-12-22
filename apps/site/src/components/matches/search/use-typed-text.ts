import { useEffect, useEffectEvent, useState } from 'react'
import { addressText, searchableText } from './search-text'

const typingPauseMs = 200

type TypedText = { typed: string; type: (typed: string) => void; clear: () => void }

// the text in the field, which runs ahead of the one in the address while the visitor types
export function useTypedText(text: string | undefined, onSearch: (text: string | undefined) => void): TypedText {
  const [typed, setTyped] = useState(text ?? '')
  const [lastText, setLastText] = useState(text)
  const [asked, setAsked] = useState(text)

  if (text !== lastText) {
    setLastText(text)

    // the back button or a link changed it. the visitor may have typed on since they asked for a text themselves
    if (text !== asked) {
      setAsked(text)
      setTyped(text ?? '')
    }
  }

  function ask(next: string | undefined) {
    if (next !== text) {
      setAsked(next)
      onSearch(next)
    }
  }

  const askTyped = useEffectEvent(() => ask(addressText(typed)))

  useEffect(() => {
    const timer = setTimeout(askTyped, typingPauseMs)

    return () => clearTimeout(timer)
  }, [typed])

  function clear() {
    setTyped('')
    ask(undefined)
  }

  return { typed, type: (next) => setTyped(searchableText(next)), clear }
}

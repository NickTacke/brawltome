import type { RefObject } from 'react'
import { useEffect } from 'react'
import { useLatest } from './use-latest'

// a click leaves the focus on a button without showing it, tab shows it
const isClicked = (button: HTMLButtonElement) => document.activeElement === button && !button.matches(':focus-visible')

// a page from the server shows the button before anything listens to it, and until then only the browser remembers a
// click. what a click does has to be ready, so this comes after the hook that makes the player
export function useEarlyClick(buttonRef: RefObject<HTMLButtonElement | null>, onEarlyClick: () => void): void {
  const latestOnEarlyClick = useLatest(onEarlyClick)

  useEffect(() => {
    if (buttonRef.current && isClicked(buttonRef.current)) {
      latestOnEarlyClick.current()
    }
  }, [buttonRef, latestOnEarlyClick])
}

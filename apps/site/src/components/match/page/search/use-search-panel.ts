import type { FocusEvent, RefObject } from 'react'
import { useEffect } from 'react'
import { useLatest } from '../use-latest'
import type { SearchMenuState } from './use-search-menu'

// closes the menu under the field once the reader is somewhere else, and keeps the option the keys are on in sight
export function useSearchPanel(rootRef: RefObject<HTMLElement | null>, search: SearchMenuState, isPanelOpen: boolean) {
  const activeKey = search.active?.key
  const closeRef = useLatest(search.close)

  useEffect(() => {
    if (activeKey !== undefined) {
      rootRef.current?.querySelector('[data-active=true]')?.scrollIntoView({ block: 'nearest' })
    }
  }, [rootRef, activeKey])

  // something focused that goes away takes the focus with it and tells nobody
  useEffect(() => {
    const onPress = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        closeRef.current()
      }
    }

    if (isPanelOpen) {
      window.addEventListener('pointerdown', onPress)
    }

    return () => window.removeEventListener('pointerdown', onPress)
  }, [rootRef, closeRef, isPanelOpen])

  const onBlur = (event: FocusEvent) => {
    if (isPanelOpen && !rootRef.current?.contains(event.relatedTarget)) {
      search.close()
    }
  }

  return { onBlur }
}

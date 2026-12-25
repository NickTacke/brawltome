import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { SearchMenuState } from './use-search-menu'

const touchOnly = '(pointer: coarse)'

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(touchOnly)

  query.addEventListener('change', onChange)

  return () => query.removeEventListener('change', onChange)
}

// under a finger the menu is a sheet from the bottom, where the keyboard only comes once its field is pressed
export function useSearchSheet({ isOpen }: Pick<SearchMenuState, 'isOpen'>) {
  const sheetRef = useRef<HTMLDialogElement>(null)

  const isTouch = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(touchOnly).matches,
    () => false,
  )

  useEffect(() => {
    const sheet = sheetRef.current

    if (isOpen && isTouch) {
      sheet?.showModal()
    } else {
      sheet?.close()
    }
  }, [isOpen, isTouch])

  // a press beside the sheet lands on the dialog itself
  useEffect(() => {
    const sheet = sheetRef.current

    const onPress = (event: MouseEvent) => {
      if (event.target === sheet) {
        sheet?.close()
      }
    }

    sheet?.addEventListener('click', onPress)

    return () => sheet?.removeEventListener('click', onPress)
  }, [isTouch])

  return { isTouch, sheetRef }
}

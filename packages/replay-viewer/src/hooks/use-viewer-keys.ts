import type { RefObject } from 'react'
import { useEffect } from 'react'
import type { KeyAction } from './keyboard'
import { keyActionOf } from './keyboard'
import { useLatest } from './use-latest'

// the keys belong to the viewer while focus is inside it, or while nothing has focus and the viewer was the last thing
// clicked, so two viewers on a page never both take a key
export function useViewerKeys(
  rootRef: RefObject<HTMLElement | null>,
  isEnabled: boolean,
  onAction: (action: KeyAction) => void,
): void {
  const onActionRef = useLatest(onAction)

  useEffect(() => {
    if (!isEnabled) {
      return
    }

    let wasClickedLast = false

    const onPointerDown = (event: PointerEvent) => {
      wasClickedLast = event.target instanceof Node && rootRef.current?.contains(event.target) === true
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // a widget in the page's own content that handled the key keeps it
      if (event.defaultPrevented && isInPageContent(event.target)) {
        return
      }

      const root = rootRef.current
      const focused = document.activeElement
      const hasFocus = root !== null && focused !== null && root.contains(focused)
      const isIdle = (focused === null || focused === document.body) && wasClickedLast
      const action = hasFocus || isIdle ? keyActionOf(event) : undefined

      if (!action) {
        return
      }

      event.preventDefault()
      onActionRef.current(action)
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [rootRef, isEnabled, onActionRef])
}

function isInPageContent(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.btv-page') !== null
}

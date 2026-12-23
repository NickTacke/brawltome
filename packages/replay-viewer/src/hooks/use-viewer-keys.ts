import type { RefObject } from 'react'
import { useEffect } from 'react'
import type { KeyAction } from './keyboard'
import { actionOfReleasedKey, keyActionOf } from './keyboard'
import { isHandledByPage } from './page-keys'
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
      const root = rootRef.current

      // a viewer that failed has no root, which must not match a click outside every viewer
      wasClickedLast = root !== null && event.target instanceof Element && event.target.closest('.btv') === root
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // a widget in the page's own content that handled the key keeps it
      if (isHandledByPage(event)) {
        return
      }

      const root = rootRef.current
      const focused = document.activeElement
      // only the innermost viewer takes the key when one sits inside another's children
      const hasFocus = root !== null && focused?.closest('.btv') === root
      const isIdle = (focused === null || focused === document.body) && wasClickedLast
      const action = hasFocus || isIdle ? keyActionOf(event) : undefined

      if (!action) {
        return
      }

      event.preventDefault()
      onActionRef.current(action)
    }

    const onKeyUp = (event: KeyboardEvent) => {
      const action = actionOfReleasedKey(event.key)

      if (action) {
        onActionRef.current(action)
      }
    }

    // a key let go in another window never tells this one
    const onBlur = () => onActionRef.current({ type: 'names', isHeld: false })

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [rootRef, isEnabled, onActionRef])
}

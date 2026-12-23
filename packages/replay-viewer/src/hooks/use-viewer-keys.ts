import type { RefObject } from 'react'
import { useEffect } from 'react'
import type { KeyAction } from './keyboard'
import { keyActionOf } from './keyboard'
import { isHandledByPage } from './page-keys'
import { useLatest } from './use-latest'
import { hasKeys, isInViewer } from './viewer-focus'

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
      wasClickedLast = isInViewer(rootRef.current, event.target)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // a widget in the page's own content that handled the key keeps it
      if (isHandledByPage(event)) {
        return
      }

      const action = hasKeys(rootRef.current, wasClickedLast) ? keyActionOf(event) : undefined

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

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { isTypedInto } from './keyboard'
import { isHandledByPage } from './page-keys'
import { useLatest } from './use-latest'
import { hasKeys, isInViewer } from './viewer-focus'

function hasModifier(event: KeyboardEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey
}

// a Tab the viewer has no use for moves the focus, as anywhere else on a page
function isMovingFocus(event: KeyboardEvent, root: HTMLElement | null, isWanted: boolean): boolean {
  return event.shiftKey || !isWanted || isTypedInto(event.target) || !hasKeys(root, true)
}

// whether Tab is held for the viewer, which takes it only while isWanted and after a click in it. someone who moves
// through the page by Tab hasn't clicked, so Tab keeps moving them, and Shift+Tab or Escape hands it back after a click
export function useHeldTab(rootRef: RefObject<HTMLElement | null>, isEnabled: boolean, isWanted: boolean): boolean {
  const [isHeld, setIsHeld] = useState(false)
  const isWantedRef = useLatest(isWanted)

  useEffect(() => {
    if (!isEnabled) {
      return
    }

    let isOurs = false

    const letGo = () => setIsHeld(false)

    const onPointerDown = (event: PointerEvent) => {
      isOurs = isInViewer(rootRef.current, event.target)
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // a mac never says that a key was let go while cmd is down
      if (hasModifier(event)) {
        letGo()

        return
      }

      if (event.key === 'Escape') {
        isOurs = false
      }

      if (event.key !== 'Tab' || isHandledByPage(event)) {
        return
      }

      // whoever moves the focus goes by keyboard from there on
      if (isMovingFocus(event, rootRef.current, isWantedRef.current)) {
        isOurs = false
      }

      if (isOurs) {
        event.preventDefault()
        setIsHeld(true)
      }
    }

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        letGo()
      }
    }

    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    // a key let go in another window never tells this one
    window.addEventListener('blur', letGo)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', letGo)
      letGo()
    }
  }, [rootRef, isEnabled, isWantedRef])

  return isHeld
}

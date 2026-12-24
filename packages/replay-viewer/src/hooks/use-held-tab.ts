import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { isTypedInto } from './keyboard'
import { isHandledByPage } from './page-keys'
import { useLatest } from './use-latest'
import { hasKeys, isInViewer } from './viewer-focus'

function hasModifier(event: KeyboardEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey
}

const pageFormControl = ':is(.btv-page, .btv-seek-page) :is(input, select, textarea, label)'

// whether the visitor clicked the viewer to use it, and not to fill in a form of the page's inside it
function isClickForViewer(event: PointerEvent, root: HTMLElement | null): boolean {
  // a screen reader's press comes as a mouse's, but presses with nothing. its user goes by keyboard
  const isPressed = event.pressure > 0
  const isInForm = event.target instanceof Element && event.target.closest(pageFormControl) !== null

  return isPressed && !isInForm && isInViewer(root, event.target)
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
      isOurs = isClickForViewer(event, rootRef.current)
    }

    const onAnyKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        isOurs = false
      }

      // a mac never says that a key was let go while cmd is down
      if (hasModifier(event)) {
        letGo()
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || hasModifier(event) || isHandledByPage(event)) {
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

    // the focus went to another window or into an iframe, which tell this one neither that the key was let go nor
    // where the next click lands
    const onBlur = () => {
      isOurs = false
      letGo()
    }

    window.addEventListener('pointerdown', onPointerDown)
    // capture, since an open menu keeps Escape to itself and the page's content may keep any key
    window.addEventListener('keydown', onAnyKey, true)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onAnyKey, true)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('blur', onBlur)
      letGo()
    }
  }, [rootRef, isEnabled, isWantedRef])

  return isHeld
}

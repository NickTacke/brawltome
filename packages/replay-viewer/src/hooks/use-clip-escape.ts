import type { RefObject } from 'react'
import { useEffect } from 'react'
import { pressKeepingFocus } from '../ui/StageNote'
import { isTypedInto } from './keyboard'
import { useLatest } from './use-latest'

// what closes on Escape by itself, or keeps a clip of its own
const dialogs = 'dialog, [popover], [role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'
const openMenu = '.btv-menu-button[aria-expanded="true"]'

// whether something else on the page wants this Escape: a field, an open menu, another viewer, or a dialog the viewer
// isn't in
function isForAnother(target: Element | null, root: HTMLElement): boolean {
  if (isTypedInto(target) || root.querySelector(openMenu)) {
    return true
  }

  const owner = target?.closest(`.btv, ${dialogs}`)

  return owner ? !owner.contains(root) : false
}

// lets go of a clip on Escape, wherever the focus is, as picking one also happens in the page round the viewer. a dialog
// the viewer sits in stays open
export function useClipEscape(rootRef: RefObject<HTMLElement | null>, isPicking: boolean, cancel: () => void): void {
  const cancelRef = useLatest(cancel)

  useEffect(() => {
    if (!isPicking) {
      return
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const { current: root } = rootRef

      if (event.key !== 'Escape' || event.defaultPrevented || !root || isForAnother(target, root)) {
        return
      }

      const isInside = target instanceof HTMLElement && root.contains(target)

      event.preventDefault()

      if (isInside || root.closest(dialogs)) {
        event.stopPropagation()
      }

      if (isInside) {
        pressKeepingFocus(target, cancelRef.current)

        return
      }

      cancelRef.current()
    }

    // capture, so it runs before a host dialog's own Escape handler
    window.addEventListener('keydown', onKeyDown, true)

    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [rootRef, isPicking, cancelRef])
}
